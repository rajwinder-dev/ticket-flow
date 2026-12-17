import {
  createEmailProviderInput,
  createSmtpInput,
  updateEmailProviderInput,
  validUuidParams,
} from "@org/zod";
import express, { Router } from "express";
import { validationMiddleware } from "../../core/middleware/validationMiddleware.js";
import { authMiddleware } from "../auth/auth.middleware.js";
import { EmailController } from "./email.controller.js";

const emailRouter: Router = express.Router();

emailRouter.use(
  authMiddleware.protectedRoute,
  authMiddleware.tenant,
  authMiddleware.restrictToOwner,
);
emailRouter.post("/test", EmailController.testEmail);
emailRouter.post(
  "/",
  authMiddleware.restrictToOwner,
  validationMiddleware(createEmailProviderInput),
  EmailController.createProvider,
);
emailRouter.get("/", EmailController.getProviders);
emailRouter.post(
  "/smtp",
  authMiddleware.restrictToOwner,
  validationMiddleware(createSmtpInput),
  EmailController.createSMTP,
);
emailRouter.patch(
  "/:id",
  authMiddleware.restrictToOwner,
  validationMiddleware({ ...validUuidParams, ...updateEmailProviderInput }),
  EmailController.updateCredentials,
);
emailRouter.delete(
  "/:id",
  authMiddleware.restrictToOwner,
  validationMiddleware(validUuidParams),
  EmailController.deleteCredentials,
);
export default emailRouter;
