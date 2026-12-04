import { z } from "zod/v4";
import { SEN_MAX } from "../money";

export const senSchema = z.number().int().min(0).max(SEN_MAX);
export const signedSenSchema = z.number().int().min(-SEN_MAX).max(SEN_MAX);
export const uuidSchema = z.uuid();
export const pinSchema = z.string().regex(/^\d{4}$/, "PIN must be exactly 4 digits");
export const clientMutationIdSchema = z.string().min(8).max(64).optional();
