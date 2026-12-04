import type {
  ApiError,
  AuthMeDto,
  PinUnlockResponse,
  StaffDto,
  TerminalBindResponse,
} from "@baiki/shared";
import type { ApiClient } from "./index";

/** Compile-time contract checks: Eden types must be non-any and match the shared DTOs. */
type IsAny<T> = 0 extends 1 & T ? true : false;
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Assert<T extends true> = T;

type Data<F> = F extends (...args: never[]) => Promise<infer R> ? (R extends { data: infer D } ? D : never) : never;
type ErrorValue<F> = F extends (...args: never[]) => Promise<infer R> ? (R extends { error: infer E } ? E : never) : never;

type Client = ApiClient;
type Me = NonNullable<Data<Client["api"]["auth"]["me"]["get"]>>;
type Bind = NonNullable<Data<Client["api"]["auth"]["terminal"]["bind"]["post"]>>;
type Unlock = NonNullable<Data<Client["api"]["auth"]["pin"]["unlock"]["post"]>>;
type StaffList = NonNullable<Data<Client["api"]["staff"]["get"]>>;
type PinSet = NonNullable<Data<ReturnType<Client["api"]["staff"]>["pin"]["patch"]>>;
type BindError = ErrorValue<Client["api"]["auth"]["terminal"]["bind"]["post"]>;

export type Checks = [
  Assert<IsAny<Me> extends false ? true : false>,
  Assert<IsAny<Bind> extends false ? true : false>,
  Assert<IsAny<Unlock> extends false ? true : false>,
  Assert<IsAny<StaffList> extends false ? true : false>,
  Assert<IsAny<PinSet> extends false ? true : false>,
  Assert<Equal<Me, AuthMeDto>>,
  Assert<Equal<Bind, TerminalBindResponse>>,
  Assert<Equal<Unlock, PinUnlockResponse>>,
  Assert<Equal<StaffList, StaffDto[]>>,
  Assert<Equal<PinSet, { ok: true }>>,
  Assert<ApiError extends Extract<BindError, { status: 401 }>["value"] ? true : false>,
];
