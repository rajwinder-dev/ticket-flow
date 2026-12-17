import { z } from "zod";
import {
  optionalInput,
  validBigDescription,
  validPhoneNo,
  validString,
  validUrl,
} from "./helper/zodHelper.js";

export const onboardUserInput = {
  bodySchema: z
    .object({
      user: z.object({
        // Using validString to ensure location isn't just whitespace
        location: validString.optional(),
      }),
      organization: z.object({
        name: validString,
        description: validBigDescription.optional(),
        // Ensuring team size is a realistic positive integer
        teamSize: z.number().int().nonnegative("Team size cannot be negative"),
      }),
    })
    .strict(),
};

export const updateMyDetailsInput = {
  bodySchema: z
    .object({
      phoneNo: optionalInput(validPhoneNo),
      avatar: optionalInput(validUrl),
      location: optionalInput(validString),
    })
    .strict(),
};

export const userSchemaResponse = z.object({
  location: z.string().nullable().optional(),
  phoneNo: z.string().nullable().optional(),
  avatar: z.string().nullable().optional(),
  id: z.string(),
  code: z.string().nullable().optional(),
  active: z.boolean(),
  isOnboarded: z.boolean().optional(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  email: z.email(),
  name: z.string().nullable().optional(),
  username: z.string().nullable().optional(),
});

// --- Inferred Types ---
export type UserSchema = z.infer<typeof userSchemaResponse>;
export type UpdateMyDetailsInput = z.infer<typeof updateMyDetailsInput.bodySchema>;
export type OnBoardUserInput = z.infer<typeof onboardUserInput.bodySchema>;
