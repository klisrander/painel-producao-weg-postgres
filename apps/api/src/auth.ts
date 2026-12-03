import {
  Injectable,
  Inject,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
  SetMetadata,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { Request } from "express";
import type { Principal, Permission } from "@panel/contracts";
import { principalFromClaims } from "./policy.js";
import { configuration } from "./config.js";
export type AuthRequest = Request & { principal: Principal };
export const Require = (permission: Permission) =>
  SetMetadata("permission", permission);
export const Public = () => SetMetadata("public", true);
export const CONFIG = Symbol("CONFIG");
export type Config = ReturnType<typeof configuration>;
function diagnoseTokenRejection(error: unknown) {
  if (process.env.NODE_ENV !== "development") return;
  const e = error as {
    code?: string;
    claim?: string;
    cause?: { code?: string };
  };
  const known: Record<string, string> = {
    ERR_JWT_EXPIRED: "token_expired",
    ERR_JWS_SIGNATURE_VERIFICATION_FAILED: "signature_invalid",
    ERR_JWKS_NO_MATCHING_KEY: "signing_key_missing",
    ERR_JWKS_TIMEOUT: "jwks_unavailable",
    ERR_JOSE_ALG_NOT_ALLOWED: "algorithm_rejected",
  };
  let reason = Object.hasOwn(known, e?.code || "")
    ? known[e.code!]
    : "validation_failed";
  if (e?.code === "ERR_JWT_CLAIM_VALIDATION_FAILED")
    reason =
      e.claim === "aud"
        ? "audience_mismatch"
        : e.claim === "iss"
          ? "issuer_mismatch"
          : "claims_invalid";
  const tlsCodes = [
    "SELF_SIGNED_CERT_IN_CHAIN",
    "DEPTH_ZERO_SELF_SIGNED_CERT",
    "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
    "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
    "CERT_HAS_EXPIRED",
    "ERR_TLS_CERT_ALTNAME_INVALID",
  ];
  if ([e?.code, e?.cause?.code].some((code) => code && tlsCodes.includes(code)))
    reason = "issuer_tls_error";
  // Log only fixed categories. Errors can contain complete tokens or claims.
  console.warn(JSON.stringify({ event: "auth_token_rejected", reason }));
}
@Injectable()
export class AccessGuard implements CanActivate {
  private readonly jwks;
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {
    const url = new URL(config.jwks);
    if (url.protocol !== "https:" && process.env.NODE_ENV !== "test")
      throw Error("HTTPS JWKS required");
    this.jwks = createRemoteJWKSet(url, {
      timeoutDuration: 5000,
      cooldownDuration: 30000,
    });
  }
  async canActivate(ctx: ExecutionContext) {
    if (
      this.reflector.getAllAndOverride("public", [
        ctx.getHandler(),
        ctx.getClass(),
      ])
    )
      return true;
    const req = ctx.switchToHttp().getRequest<AuthRequest>();
    const match = /^Bearer ([^\s]+)$/.exec(req.headers.authorization || "");
    if (!match || match[1].length > 32768)
      throw new UnauthorizedException({ code: "unauthenticated" });
    try {
      const { payload } = await jwtVerify(match[1], this.jwks, {
        issuer: this.config.issuer,
        audience: this.config.audience,
        algorithms: ["RS256", "PS256", "ES256"],
        requiredClaims: ["exp", "iat", "sub", "iss"],
      });
      if (this.config.introspection) {
        const result = await fetch(
          this.config.issuer.replace(/\/$/, "") +
            "/protocol/openid-connect/token/introspect",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded",
              Authorization:
                "Basic " +
                Buffer.from(
                  encodeURIComponent(this.config.introspectionClientId!) +
                    ":" +
                    encodeURIComponent(this.config.introspectionSecret!),
                ).toString("base64"),
            },
            body: new URLSearchParams({
              token: match[1],
              token_type_hint: "access_token",
            }),
            signal: AbortSignal.timeout(5000),
          },
        );
        if (!result.ok)
          throw new ServiceUnavailableException({
            code: "service_unavailable",
          });
        if (((await result.json()) as { active?: boolean }).active !== true)
          throw Error("inactive_token");
      }
      req.principal = principalFromClaims(payload, this.config.mapping);
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      diagnoseTokenRejection(error);
      throw new UnauthorizedException({ code: "unauthenticated" });
    }
    const permission = this.reflector.getAllAndOverride<Permission>(
      "permission",
      [ctx.getHandler(), ctx.getClass()],
    );
    if (permission && !req.principal.permissions.includes(permission))
      throw new ForbiddenException({ code: "forbidden" });
    return true;
  }
}
