import { cert, getApps, initializeApp } from "firebase-admin/app";
import serviceAccount from "./serviceAccountKey.json" with { type: "json" };

if (!getApps().length) {
  initializeApp({
    credential: cert(serviceAccount),
  });
}

export default { initializeApp, cert, getApps };
