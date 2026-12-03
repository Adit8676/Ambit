import { createHmac, randomBytes, randomInt } from "node:crypto";

export async function verification(db, secret) {
  const codes = db.collection("email_challenges");
  await codes.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
  const digest = (id, code) => createHmac("sha256", secret).update(id + ":" + code).digest("hex");
  async function issue(email, purpose, payload) {
    const id = randomBytes(24).toString("hex");
    if (!payload) return id;
    const code = String(randomInt(100000, 1000000));
    const action = purpose === "signup" ? "Verify your Ambit account" : "Reset your Ambit password";
    const message = "Enter the following code in Ambit within 10 minutes. For your security, keep this code private.";
    const footer = "If you did not request this, you can safely ignore this email.";
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST", signal: AbortSignal.timeout(12000),
      headers: { "api-key": process.env.BREVO_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ sender: { name: "Ambit", email: process.env.BREVO_SENDER_EMAIL }, to: [{ email }],
        subject: action, textContent: [action, message, code, footer].join("\n\n"),
        htmlContent: '<div style="max-width:480px;margin:auto;padding:28px;font:16px/1.6 Arial;color:#203d30"><b>ambit.</b><h1 style="font-size:24px">'+action+'</h1><p>'+message+'</p><p style="background:#e2ebe1;padding:16px;font-size:28px;letter-spacing:5px">'+code+'</p><p>'+footer+'</p></div>' })
    });
    if (!response.ok) throw Object.assign(Error("Email delivery unavailable"), {status:503});
    await codes.insertOne({ _id:id, purpose, payload, digest:digest(id,code), attempts:0, expires:new Date(Date.now()+600000) });
    return id;
  }
  async function consume(id, code, purpose) {
    if(typeof id!=="string" || typeof code!=="string" || !/^\d{6}$/.test(code)) return null;
    const filter={_id:id,purpose,expires:{$gt:new Date()},attempts:{$lt:5}};
    const record=await codes.findOneAndDelete({...filter,digest:digest(id,code)});
    if(!record) await codes.updateOne(filter,{$inc:{attempts:1}});
    return record?.payload;
  }
  return {issue,consume};
}
