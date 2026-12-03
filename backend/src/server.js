import { verification } from "./verification.js";
import express from "express";
import { rateLimit } from "express-rate-limit";
import session from "cookie-session";
import { MongoClient } from "mongodb";
import {
  randomBytes,
  randomInt,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { rank } from "./rank.js";

const { MONGODB_URI, SECRET_KEY, PORT = 5050 } = process.env;
if (!MONGODB_URI || !SECRET_KEY)
  throw Error("Set MONGODB_URI and SECRET_KEY before starting Ambit.");
const client = new MongoClient(MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGODB_DB || "ambit");
const otp = await verification(db, SECRET_KEY);
const users = db.collection("users"),
  listings = db.collection("listings"),
  applications = db.collection("applications");
await Promise.all([
  users.createIndex({ email: 1 }, { unique: true }),
  applications.createIndex({ user_id: 1, listing_id: 1 }, { unique: true }),
]);
const catalog = JSON.parse(
  await readFile(new URL("./catalog.json", import.meta.url), "utf8"),
);
const names = [...new Set(catalog.map((l) => l.org))];
const uid = () => randomInt(100000, 2 ** 46);
const day = (offset) =>
  new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
for (const item of catalog) {
  const { id, ...data } = item;
  await listings.updateOne(
    { _id: id },
    {
      $setOnInsert: {
        ...data,
        org_id: names.indexOf(item.org) + 1,
        deadline: day(9 + id),
        start_date: item.kind === "event" ? day(12 + id) : "",
      },
    },
    { upsert: true },
  );
}
const app = express(),
  derive = promisify(scrypt);
// Render terminates HTTPS at its proxy. Direct local requests use the socket IP.
app.set("trust proxy", process.env.RENDER === "true" ? 1 : false);
function authLimit(windowMs, limit, message, skipSuccessfulRequests = false) {
  return rateLimit({
    windowMs,
    limit,
    skipSuccessfulRequests,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: message },
  });
}
app.post("/api/login", authLimit(
  15 * 60_000, 10, "Too many sign-in attempts. Try again in 15 minutes.", true,
));
app.post("/api/signup", authLimit(
  15 * 60_000, 15, "Too many signup attempts. Try again in a few minutes.",
));
app.use("/api/recovery", authLimit(15 * 60_000, 15, "Too many attempts. Try again later."));
app.post("/api/profile", express.json({ limit: "3mb" }));
app.use(express.json({ limit: "64kb" }));
app.use(
  session({
    name: "ambit",
    keys: [SECRET_KEY],
    maxAge: 7 * 86400000,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === "1",
  }),
);
const fail = (status, message) => {
  throw Object.assign(Error(message), { status });
};
const str = (value = "", limit = 1000) => {
  if (typeof value !== "string" || value.length > limit)
    fail(400, "Invalid text field.");
  return value.trim();
};
const tags = (value) => {
  if (!Array.isArray(value) || value.length > 100)
    fail(400, "Choose valid skills or interests.");
  return [...new Set(value.map((v) => str(v, 100)).filter(Boolean))];
};
const normalizeMode = (value) => {
  const mode = str(value, 250);
  if (!mode) return "";
  const key = mode.toLowerCase().replace(/[\s_-]+/g, "");
  const canonical = {
    remote: "Remote",
    hybrid: "Hybrid",
    onsite: "In person",
    inperson: "In person",
  }[key];
  if (!canonical) fail(400, "Choose Remote, Hybrid, or In person.");
  return canonical;
};
const ok = (res) => res.json({ ok: true });
const empty = {
  user: null,
  listings: [],
  organizations: [],
  applications: [],
  inbox: [],
  saved: [],
  following: [],
};
app.use("/api", async (req, res, next) => {
  if (req.method !== "GET" && req.headers["sec-fetch-site"] === "cross-site")
    fail(403, "Open Ambit to continue.");
  req.user = req.session?.uid
    ? await users.findOne(
        { _id: req.session.uid, sessionVersion:req.session.version ?? null },
        { projection: { password: 0, resume: 0 } },
      )
    : null;
  if (
    !req.user &&
    ![
      "/signup", "/signup/verify", "/recovery/start", "/recovery/verify", "/recovery/password",
      "/login",
      "/logout",
      "/state",
    ].includes(req.path)
  )
    fail(401, "Sign in to continue.");
  next();
});
function resumeFields(encoded) {
  if (typeof encoded !== "string" || encoded.length > 2796204)
    fail(400, "Choose a PDF up to 2 MB.");
  const pdf = Buffer.from(encoded, "base64");
  if (pdf.length > 2097152 || pdf.toString("base64") !== encoded ||
      pdf.toString("ascii", 0, 5) !== "%PDF-" || !pdf.subarray(-1024).includes("%%EOF"))
    fail(400, "Choose a valid PDF up to 2 MB.");
  return { resume: pdf, hasResume: true };
}
app.get("/api/applications/:id/resume", async (req, res) => {
  if (req.user.role !== "organization") fail(403, "Organization access required.");
  const submission = await applications.findOne({ _id: Number(req.params.id), org_id: req.user._id });
  if (!submission || !await listings.findOne({ _id: submission.listing_id, org_id: req.user._id, kind: "job" }))
    fail(404, "Application unavailable.");
  const candidate = await users.findOne({ _id: submission.user_id, role: "candidate" }, { projection: { resume: 1 } });
  if (!candidate?.resume) fail(404, "No resume attached.");
  res.set({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" })
    .attachment(submission.name.replace(/[^a-z0-9 -]/gi, "").slice(0, 80) + "-Resume.pdf")
    .send(Buffer.from(candidate.resume.buffer));
});
app.post("/api/signup", async (req, res) => {
  const b = req.body,
    email = str(b.email, 254).toLowerCase(),
    name = str(b.name, 100);
  if (
    !name ||
    !/^\S+@[^\s@]+\.\S+$/.test(email) ||
    !["candidate", "organization"].includes(b.role) ||
    typeof b.password !== "string" ||
    b.password.length < 8 ||
    b.password.length > 256
  )
    fail(
      400,
      "Enter a name, valid email, account type and password of 8–256 characters.",
    );
  const salt = randomBytes(16).toString("hex"),
    id = uid();
  const hash = (await derive(b.password, salt, 64)).toString("hex");
  const user = {
    _id: id,
    email,
    name,
    role: b.role,

    password: salt + ":" + hash,
    skills: [],
    interests: [],
    goal: "",
    mode: "",
    location: "",
    level: "",
    saved: [],
    following: [],
  };
  if(await users.findOne({email},{projection:{_id:1}})) fail(409,"Email already registered.");
  res.json({challenge:await otp.issue(email,"signup",user)});
});
app.post("/api/signup/verify", async(req,res)=>{
  const user=await otp.consume(req.body.challenge,req.body.code,"signup");
  if(!user) fail(400,"Invalid or expired code. Request a new code.");
  const id=user._id;
  await users.insertOne(user);
  req.session = { uid: id };
  ok(res);
});
app.post("/api/recovery/start",async(req,res)=>{
  const email=str(req.body.email,254).toLowerCase();
  const user=await users.findOne({email},{projection:{_id:1,password:1}});
  res.json({challenge:await otp.issue(email,"reset",user)});
});
app.post("/api/recovery/verify",async(req,res)=>{
  const user=await otp.consume(req.body.challenge,req.body.code,"reset");
  if(!user) fail(400,"Invalid or expired code. Request a new code.");
  const token=randomBytes(32).toString("hex");
  await db.collection("email_challenges").insertOne({_id:token,purpose:"password",payload:user,expires:new Date(Date.now()+600000)});
  res.json({token});
});
app.post("/api/recovery/password",async(req,res)=>{
  const {password,token}=req.body;
  if(typeof password!=="string" || password.length<8 || password.length>256) fail(400,"Use 8-256 characters.");
  const grant=typeof token==="string" && await db.collection("email_challenges").findOneAndDelete({_id:token,purpose:"password",expires:{$gt:new Date()}});
  if(!grant) fail(400,"Request a new reset code.");
  const salt=randomBytes(16).toString("hex");
  const hash=(await derive(password,salt,64)).toString("hex");
  const result=await users.updateOne(grant.payload,{$set:{password:salt+":"+hash,sessionVersion:randomBytes(16).toString("hex")}});
  if(!result.modifiedCount) fail(409,"Request a new reset code.");
  ok(res);
});
app.post("/api/login", async (req, res) => {
  const user = await users.findOne({
    email: str(req.body.email, 254).toLowerCase(),
  });
  const [salt, hash] = user?.password.split(":") || [];
  if (
    !user ||
    typeof req.body.password !== "string" ||
    req.body.password.length > 256 ||
    !timingSafeEqual(
      await derive(req.body.password, salt, 64),
      Buffer.from(hash, "hex"),
    )
  )
    fail(401, "Check your email and password.");
  req.session = { uid: user._id, version:user.sessionVersion };
  ok(res);
});
app.post("/api/logout", (req, res) => {
  req.session = null;
  ok(res);
});
app.post("/api/profile", async (req, res) => {
  const edit = req.user.role === "candidate" && req.body.resume ? resumeFields(req.body.resume) : {};
  for (const k of ["skills", "interests", "goal", "mode", "location", "level"])
    if (k in req.body)
      edit[k] = ["skills", "interests"].includes(k)
        ? tags(req.body[k])
        : k === "mode"
          ? normalizeMode(req.body[k])
          : str(req.body[k]);
  if (Object.keys(edit).length)
    await users.updateOne({ _id: req.user._id }, { $set: edit });
  ok(res);
});
const expose = ({ _id, ...v }) => ({ id: _id, ...v });
app.get("/api/state", async (req, res) => {
  if (!req.user) return res.json(empty);
  const { _id: id, saved, following, ...profile } = req.user;
  const [rows, orgs, counts, mine, inbox] = await Promise.all([
    listings.find().toArray(),
    users.find({ role: "organization" }, { projection: { name: 1 } }).toArray(),
    users
      .aggregate([
        { $unwind: "$following" },
        { $group: { _id: "$following", n: { $sum: 1 } } },
      ])
      .toArray(),
    applications.find({ user_id: id }).toArray(),
    applications.find({ org_id: id }).toArray(),
  ]);
  const resumeOwners = new Set(await users.distinct("_id", { _id: { $in: inbox.map(a => a.user_id) }, hasResume: true }));
  const organizations = [
    ...names.map((name, i) => ({ id: i + 1, name })),
    ...orgs.map(expose),
  ].map((o) => ({
    ...o,
    followers: counts.find((c) => c._id === o.id)?.n || 0,
  }));
  res.json({
    user: {
      id,
      ...profile,
      org_id: profile.role === "organization" ? id : null,
    },
    saved,
    following,
    organizations,
    listings: rank(rows.map(expose), profile),
    applications: mine.map(expose),
    inbox: inbox.map(a => ({ ...expose(a), hasResume: resumeOwners.has(a.user_id) })),
  });
});
for (const [route, key, field] of [
  ["save", "listing_id", "saved"],
  ["follow", "org_id", "following"],
]) {
  app.post("/api/" + route, async (req, res) => {
    const id = req.body[key];
    if (!Number.isSafeInteger(id)) fail(400, "Invalid selection.");
    const exists =
      route === "save"
        ? await listings.findOne({ _id: id })
        : (id >= 1 && id <= names.length) ||
          (await users.findOne({ _id: id, role: "organization" }));
    if (!exists) fail(404, "Item unavailable.");
    await users.updateOne({ _id: req.user._id }, [
      {
        $set: {
          [field]: {
            $cond: [
              { $in: [id, "$" + field] },
              { $setDifference: ["$" + field, [id]] },
              { $concatArrays: ["$" + field, [id]] },
            ],
          },
        },
      },
    ]);
    ok(res);
  });
}
app.post("/api/apply", async (req, res) => {
  if (req.user.role !== "candidate") fail(403, "Candidates only.");
  if (!Number.isSafeInteger(req.body.listing_id)) fail(400, "Invalid listing.");
  const l = await listings.findOne({ _id: req.body.listing_id });
  if (!l) fail(404, "Listing unavailable.");
  if (l.deadline && l.deadline < day(0)) fail(409, "The deadline has passed.");
  await applications.insertOne({
    _id: uid(),
    user_id: req.user._id,
    org_id: l.org_id,
    listing_id: l._id,
    title: l.title,
    name: req.user.name,
    email: req.user.email,
    note: str(req.body.note, 4000),
    status: l.kind === "job" ? "Applied" : "Registered",
    created_at: new Date(),
  });
  ok(res);
});
app.delete("/api/applications/:id", async (req, res) => {
  if (
    !(
      await applications.deleteOne({
        _id: Number(req.params.id),
        user_id: req.user._id,
      })
    ).deletedCount
  )
    fail(404, "Submission unavailable.");
  ok(res);
});
app.patch("/api/applications/:id", async (req, res) => {
  const status = req.body.status;
  if (!["Accepted", "Declined", "Shortlisted"].includes(status))
    fail(400, "Invalid status.");
  if (
    !(
      await applications.updateOne(
        { _id: Number(req.params.id), org_id: req.user._id },
        { $set: { status } },
      )
    ).matchedCount
  )
    fail(404, "Submission unavailable.");
  ok(res);
});
app.use("/api/listings", (req, res, next) => {
  if (req.user.role !== "organization")
    fail(403, "Organization account required.");
  next();
});
async function publish(req, res) {
  const id = req.params.id ? Number(req.params.id) : uid(),
    filter = { _id: id, org_id: req.user._id };
  const existing = req.params.id ? await listings.findOne(filter) : {};
  if (!existing) fail(404, "Listing unavailable.");
  const data = { ...existing, ...req.body },
    item = {};
  for (const key of [
    "title",
    "description",
    "mode",
    "location",
    "level",
    "deadline",
    "start_date",
    "compensation",
  ])
    item[key] =
      key === "mode"
        ? normalizeMode(data[key])
        : str(data[key], key === "description" ? 10000 : 250);
  if (!item.title || !item.description)
    fail(400, "Enter a title and description.");
  const types = {
    job: ["Internship", "Full-time"],
    event: ["Workshop", "Hackathon", "Seminar", "Networking", "Conference"],
  };
  if (
    !Object.hasOwn(types, data.kind) ||
    !types[data.kind].includes(data.category)
  )
    fail(400, "Invalid category.");
  for (const d of [item.deadline, item.start_date])
    if (
      d &&
      (!/^\d{4}-\d\d-\d\d$/.test(d) ||
        !Number.isFinite(Date.parse(d)) ||
        new Date(d).toISOString().slice(0, 10) !== d)
    )
      fail(400, "Invalid date.");
  if (item.deadline && item.start_date && item.deadline > item.start_date)
    fail(400, "Deadline must precede start date.");
  Object.assign(item, {
    skills: tags(data.skills || []),
    kind: data.kind,
    category: data.category,
    org: req.user.name,
    org_id: req.user._id,
  });
  if (req.params.id) await listings.updateOne(filter, { $set: item });
  else await listings.insertOne({ _id: id, ...item });
  res.json({ ok: true, id });
}
app.post("/api/listings", publish);
app.patch("/api/listings/:id", publish);
app.delete("/api/listings/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (
    !(await listings.deleteOne({ _id: id, org_id: req.user._id })).deletedCount
  )
    fail(404, "Listing unavailable.");
  await Promise.all([
    applications.deleteMany({ listing_id: id }),
    users.updateMany({ saved: id }, { $pull: { saved: id } }),
  ]);
  ok(res);
});
app.get("/health", async (req, res) => {
  await db.command({ ping: 1 });
  ok(res);
});
const publicDir = path.resolve(import.meta.dirname, "../../frontend/public");
app.use("/static", express.static(publicDir));
app.get("/", (req, res) => res.sendFile(path.join(publicDir, "index.html")));
app.use((err, req, res, next) => {
  const status = err.code === 11000 ? 409 : err.status || 500;
  res
    .status(status)
    .json({
      error:
        status === 409
          ? "Already exists or unavailable."
          : status < 500
            ? err.message
            : "Server error.",
    });
});
app.listen(PORT, "0.0.0.0", () => console.log("Ambit listening on port", PORT));
