"""Relay's JSON API and same-origin frontend. Run: python backend/src/app.py"""
from datetime import date, timedelta
from functools import wraps
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3

from flask import Flask, abort, g, jsonify, request, session
from werkzeug.exceptions import HTTPException
from werkzeug.security import check_password_hash, generate_password_hash
from recommender import recommend
from seed import LISTINGS

ROOT = Path(__file__).resolve().parents[2]
DATA = Path(os.getenv("RELAY_DATA_DIR") or ROOT / "instance")
DATA.mkdir(parents=True, exist_ok=True)
app = Flask(__name__, static_folder=str(ROOT / "frontend" / "public"), static_url_path="/static")
secret = os.getenv("SECRET_KEY")
if not secret:
    keyfile = DATA / "session.key"
    try:
        with keyfile.open("x") as stream:
            stream.write(secrets.token_hex(32))
        keyfile.chmod(0o600)
    except FileExistsError:
        pass
    secret = keyfile.read_text().strip()
app.config.update(SECRET_KEY=secret, MAX_CONTENT_LENGTH=64*1024,
                  SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax",
                  SESSION_COOKIE_SECURE=os.getenv("COOKIE_SECURE") == "1",
                  PERMANENT_SESSION_LIFETIME=timedelta(days=7))

def db():
    if "db" not in g:
        conn = sqlite3.connect(DATA / "relay.sqlite3", timeout=10)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys=ON")
        g.db = conn
    return g.db

@app.teardown_appcontext
def close_db(_):
    if "db" in g:
        g.db.close()

def rows(sql, args=()):
    return [dict(r) for r in db().execute(sql, args)]

def setup():
    conn = db()
    conn.executescript("""
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL, role TEXT NOT NULL, profile TEXT NOT NULL DEFAULT '{}');
    CREATE TABLE IF NOT EXISTS orgs(id INTEGER PRIMARY KEY, name TEXT NOT NULL, owner INTEGER UNIQUE REFERENCES users);
    CREATE TABLE IF NOT EXISTS listings(id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES orgs, body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS saved(user_id INTEGER REFERENCES users, listing_id INTEGER REFERENCES listings ON DELETE CASCADE,
      PRIMARY KEY(user_id, listing_id));
    CREATE TABLE IF NOT EXISTS follows(user_id INTEGER REFERENCES users, org_id INTEGER REFERENCES orgs,
      PRIMARY KEY(user_id, org_id));
    CREATE TABLE IF NOT EXISTS applications(id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users,
      listing_id INTEGER REFERENCES listings ON DELETE CASCADE, note TEXT NOT NULL, status TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(user_id,listing_id));
    CREATE TABLE IF NOT EXISTS migrations(version INTEGER PRIMARY KEY);
    """)
    with conn:
        if conn.execute("INSERT OR IGNORE INTO migrations VALUES(1)").rowcount:
            orgs = {}
            for record in LISTINGS:
                name = record["org"]
                if name not in orgs:
                    orgs[name] = conn.execute("INSERT INTO orgs(name) VALUES(?)",(name,)).lastrowid
                conn.execute("INSERT INTO listings VALUES(?,?,?)",(record["id"],orgs[name],json.dumps(record)))

def body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        abort(400, "Send a JSON object.")
    return data

def string(value, length, required=False):
    if not isinstance(value, str) or len(value.strip()) > length or (required and not value.strip()):
        abort(400, f"Enter a valid value up to {length} characters.")
    return value.strip()

def tags(value):
    if not isinstance(value, list) or len(value) > 60:
        abort(400, "Provide up to 60 tags.")
    return list(dict.fromkeys(string(tag, 80, True) for tag in value))

def current():
    users = rows("SELECT id,name,email,role,profile FROM users WHERE id=?", (session.get("uid"),))
    if not users:
        return None
    user = users[0]
    profile = json.loads(user.pop("profile"))
    return {**dict(skills=[], interests=[], goal="", location="", mode="", level=""), **profile, **user}

def require(role=None):
    def wrapper(fn):
        @wraps(fn)
        def guarded(*args, **kwargs):
            g.user = current()
            if not g.user:
                abort(401, "Sign in to continue.")
            if role and g.user["role"] != role:
                abort(403, f"This action requires a {role} account.")
            return fn(*args, **kwargs)
        return guarded
    return wrapper

@app.errorhandler(HTTPException)
def http_error(exc):
    return jsonify(error=exc.description), exc.code

@app.before_request
def same_origin():
    if request.path.startswith("/api/") and request.method not in ("GET", "HEAD", "OPTIONS"):
        if request.headers.get("Sec-Fetch-Site") == "cross-site":
            abort(403, "Open Relay to make this change.")

@app.get("/health")
def health():
    db().execute("SELECT id FROM listings LIMIT 1").fetchone()
    return jsonify(ok=True)


@app.get("/")
def index():
    return app.send_static_file("index.html")

@app.post("/api/signup")
def signup():
    data = body()
    name = string(data.get("name"),100,True)
    email = string(data.get("email"),254,True).casefold()
    pwd = data.get("password")
    role = data.get("role","candidate")
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+",email) or role not in ("candidate","organization"):
        abort(400,"Choose an account type and enter a valid email.")
    if not isinstance(pwd,str) or not 8 <= len(pwd) <= 256:
        abort(400,"Use a password with 8–256 characters.")
    try:
        with db() as c:
            uid = c.execute("INSERT INTO users(name,email,password,role) VALUES(?,?,?,?)",
                (name,email,generate_password_hash(pwd),role)).lastrowid
            if role == "organization":
                c.execute("INSERT INTO orgs(name,owner) VALUES(?,?)",(name,uid))
    except sqlite3.IntegrityError:
        abort(409,"This email is already registered.")
    session.clear()
    session.update(uid=uid)
    session.permanent = True
    return jsonify(ok=True)

@app.post("/api/login")
def login():
    data = body()
    email = string(data.get("email"),254,True).casefold()
    pwd = data.get("password")
    user = db().execute("SELECT id,password FROM users WHERE email=?",(email,)).fetchone()
    if not isinstance(pwd,str) or len(pwd)>256 or not user or not check_password_hash(user["password"],pwd):
        abort(401,"Check your email and password.")
    session.clear()
    session["uid"] = user["id"]
    session.permanent = True
    return jsonify(ok=True)

@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(ok=True)

@app.post("/api/profile")
@require()
def profile():
    data = body()
    clean = {k:(tags(data[k]) if k in ("skills","interests") else string(data[k],1000))
             for k in ("skills","interests","goal","location","mode","level") if k in data}
    uid = g.user["id"]
    with db() as c:
        old = json.loads(c.execute("SELECT profile FROM users WHERE id=?",(uid,)).fetchone()[0])
        c.execute("UPDATE users SET profile=? WHERE id=?",(json.dumps({**old,**clean}),uid))
    return jsonify(ok=True)

def records():
    return [{**json.loads(r["body"]), "id":r["id"], "org_id":r["org_id"],"org":r["name"]}
            for r in rows("SELECT l.*,o.name FROM listings l JOIN orgs o ON o.id=l.org_id ORDER BY l.id")]

@app.get("/api/state")
def state():
    user = current()
    uid = user["id"] if user else None
    listings = recommend(records(), {**user,"goals":user.get("goal","")}) if user else []
    for l in listings:
        l["score"] = l.get("match")
        l["reason"] = " · ".join(l.get("reasons",[]))
    orgs = rows("""SELECT o.id,o.name,count(f.user_id) followers FROM orgs o LEFT JOIN follows f
      ON f.org_id=o.id GROUP BY o.id ORDER BY o.name""") if user else []
    applications = rows("SELECT id,listing_id,note,status,created_at FROM applications WHERE user_id=? ORDER BY id DESC",(uid,))
    inbox = rows("""SELECT a.id,a.listing_id,json_extract(l.body,'$.title') title,u.name,u.email,a.note,a.status,a.created_at
      FROM applications a JOIN users u ON u.id=a.user_id JOIN listings l ON l.id=a.listing_id
      JOIN orgs o ON o.id=l.org_id WHERE o.owner=? ORDER BY a.id DESC""",(uid,))
    if user and user["role"]=="organization":
        user["org_id"] = db().execute("SELECT id FROM orgs WHERE owner=?",(uid,)).fetchone()[0]
    return jsonify(user=user,listings=listings,organizations=orgs,applications=applications,inbox=inbox,
        saved=[r[0] for r in db().execute("SELECT listing_id FROM saved WHERE user_id=?",(uid,))],
        following=[r[0] for r in db().execute("SELECT org_id FROM follows WHERE user_id=?",(uid,))])

def record_id(data,key):
    value = data.get(key)
    if type(value) is not int or value <= 0:
        abort(400,"Choose a valid item.")
    return value

def toggle(table,col,parent):
    rid = record_id(body(),col)
    uid = g.user["id"]
    with db() as c:
        if not c.execute(f"SELECT id FROM {parent} WHERE id=?",(rid,)).fetchone():
            abort(404,"This item no longer exists.")
        if not c.execute(f"DELETE FROM {table} WHERE user_id=? AND {col}=?",(uid,rid)).rowcount:
            c.execute(f"INSERT INTO {table} VALUES(?,?)",(uid,rid))
    return jsonify(ok=True)

@app.post("/api/save")
@require()
def save():
    return toggle("saved","listing_id","listings")

@app.post("/api/follow")
@require()
def follow():
    return toggle("follows","org_id","orgs")

@app.post("/api/apply")
@require("candidate")
def apply():
    data = body()
    rid = record_id(data,"listing_id")
    row = db().execute("SELECT body FROM listings WHERE id=?",(rid,)).fetchone()
    if not row:
        abort(404,"Opportunity no longer available.")
    item = json.loads(row[0])
    if item.get("deadline") and item["deadline"] < date.today().isoformat():
        abort(409,"The deadline has passed.")
    status = "Applied" if item["kind"]=="job" else "Registered"
    try:
        with db() as c:
            c.execute("INSERT INTO applications(user_id,listing_id,note,status) VALUES(?,?,?,?)",
                     (g.user["id"],rid,string(data.get("note",""),4000),status))
    except sqlite3.IntegrityError:
        abort(409,"You already submitted for this opportunity.")
    return jsonify(ok=True)

@app.route("/api/applications/<int:rid>",methods=["PATCH","DELETE"])
@require()
def review(rid):
    uid = g.user["id"]
    with db() as c:
        if request.method=="DELETE":
            cur = c.execute("DELETE FROM applications WHERE id=? AND user_id=?",(rid,uid))
        else:
            status = body().get("status")
            if status not in ("Shortlisted","Accepted","Declined"):
                abort(400,"Choose a valid status.")
            cur = c.execute("""UPDATE applications SET status=? WHERE id=? AND listing_id IN
                (SELECT l.id FROM listings l JOIN orgs o ON o.id=l.org_id WHERE o.owner=?)""",(status,rid,uid))
        if not cur.rowcount:
            abort(404,"Submission unavailable.")
    return jsonify(ok=True)

@app.route("/api/listings",methods=["POST"])
@app.route("/api/listings/<int:rid>",methods=["PATCH","DELETE"])
@require("organization")
def publish(rid=None):
    org = db().execute("SELECT id FROM orgs WHERE owner=?",(g.user["id"],)).fetchone()[0]
    existing = {}
    if rid is not None:
        row = db().execute("SELECT body FROM listings WHERE id=? AND org_id=?",(rid,org)).fetchone()
        if not row:
            abort(404,"Listing unavailable.")
        existing = json.loads(row[0])
    with db() as c:
        if request.method=="DELETE":
            c.execute("DELETE FROM listings WHERE id=? AND org_id=?",(rid,org))
        else:
            data = {**existing,**body()}
            kinds = {"job":["Full-time","Internship"],"event":["Workshop","Hackathon","Seminar","Networking","Conference"]}
            kind = data.get("kind")
            if not isinstance(kind,str) or kind not in kinds:
                abort(400,"Choose job or event.")
            category = data.get("category",kinds[kind][0])
            if category not in kinds[kind]:
                abort(400,"Choose a category for this listing type.")
            item = {k:string(data.get(k,""),n,k in ("title","description")) for k,n in
                dict(title=140,description=10000,location=140,mode=60,level=100,compensation=140,deadline=10,start_date=10).items()}
            for k in ("deadline","start_date"):
                if item[k]:
                    try:
                        item[k] = date.fromisoformat(item[k]).isoformat()
                    except ValueError:
                        abort(400,"Enter dates in YYYY-MM-DD format.")
            if item["start_date"] and item["deadline"] and item["deadline"]>item["start_date"]:
                abort(400,"The deadline must be on or before the start date.")
            item.update(kind=kind,category=category,skills=tags(data.get("skills",[])),featured=False)
            if rid is None:
                rid = c.execute("INSERT INTO listings(org_id,body) VALUES(?,?)",(org,json.dumps(item))).lastrowid
            else:
                c.execute("UPDATE listings SET body=? WHERE id=? AND org_id=?",(json.dumps(item),rid,org))
    return jsonify(ok=True,id=rid)

with app.app_context():
    setup()

if __name__=="__main__":
    app.run(host=os.getenv("HOST","127.0.0.1"),port=int(os.getenv("PORT","5050")))
