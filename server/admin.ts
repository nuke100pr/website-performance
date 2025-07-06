import { run } from "./db";
const email = process.argv[2]?.toLowerCase();
if (!email || !run("UPDATE users SET admin=1 WHERE email=?", email).changes)
  throw Error("Specify the email of an existing account");
