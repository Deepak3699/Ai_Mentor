import { getAuth } from "firebase-admin/auth";
import cloudinary from "../config/cloudinary.js";
import sendEmail from "../utils/sendEmail.js";

export const authServices = {
  verifyGoogleIdToken(idToken) {
    return getAuth().verifyIdToken(idToken);
  },
  uploadAvatar(url, options) {
    return cloudinary.uploader.upload(url, options);
  },
  sendEmail(options) {
    return sendEmail(options);
  },
};
