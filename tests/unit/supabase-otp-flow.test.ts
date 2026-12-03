import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockAuthFns = {
  signInWithOtp: vi.fn(),
  signUp: vi.fn(),
  verifyOtp: vi.fn(),
  resend: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
  getUser: vi.fn(),
};

const mockProfilesQuery = {
  data: {
    id: "11111111-1111-4111-8111-111111111111",
    email: "otp.customer@example.com",
    full_name: "OTP Customer",
    phone: "+91-9437001122",
    preferred_city_id: null,
    is_active: true,
  },
};

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: mockAuthFns,
  }),
  createSupabaseAdminClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => (table === "profiles" ? mockProfilesQuery : { data: null }),
          eq: async () => ({ data: [{ role: "customer" }] }),
        }),
      }),
      upsert: async () => ({ error: null }),
      update: () => ({ eq: async () => ({ error: null }) }),
      insert: async () => ({ error: null }),
    }),
  }),
}));

import { resetOtpCooldownForTests } from "@/lib/auth/session";
import { POST as sendOtpPost } from "@/app/api/auth/otp/send/route";
import { POST as verifyOtpPost } from "@/app/api/auth/otp/verify/route";
import { POST as resendOtpPost } from "@/app/api/auth/otp/resend/route";
import { POST as forgotPost } from "@/app/api/auth/forgot-password/route";
import { POST as resetPost } from "@/app/api/auth/reset-password/route";
import { setEmailTransporterForTests } from "@/lib/services/email";

describe("Supabase Native 6-Digit Email OTP & Password Reset Flows", () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const prevSvc = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevMode = process.env.SWARNABHUMI_BACKEND_MODE;

  beforeEach(() => {
    vi.clearAllMocks();
    resetOtpCooldownForTests();
    process.env.SWARNABHUMI_BACKEND_MODE = "supabase";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://mock-project.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "mock-anon-key";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "mock-service-key";
  });

  it("uses Supabase native signInWithOtp, enforces resend cooldown, verifies 6-digit OTP, and rejects invalid tokens", async () => {
    setEmailTransporterForTests({
      sendMail: async () => ({ messageId: "welcome-msg-1" }),
    } as never);

    try {
      mockAuthFns.signInWithOtp.mockResolvedValue({ error: null });
      const sendRes = await sendOtpPost(
        new NextRequest("http://localhost:3000/api/auth/otp/send", {
          method: "POST",
          body: JSON.stringify({ email: "otp.customer@example.com", mode: "login" }),
        })
      );
      expect(sendRes.status).toBe(200);
      expect(mockAuthFns.signInWithOtp).toHaveBeenCalledWith(
        expect.objectContaining({
          email: "otp.customer@example.com",
          options: expect.objectContaining({ shouldCreateUser: false }),
        })
      );

      // Resend succeeds once, then cooldown blocks immediate repeat with HTTP 429
      mockAuthFns.resend.mockResolvedValue({ error: null });
      const resend1 = await resendOtpPost(
        new NextRequest("http://localhost:3000/api/auth/otp/resend", {
          method: "POST",
          body: JSON.stringify({ email: "otp.customer@example.com", type: "signup" }),
        })
      );
      expect(resend1.status).toBe(200);

      const resend2 = await resendOtpPost(
        new NextRequest("http://localhost:3000/api/auth/otp/resend", {
          method: "POST",
          body: JSON.stringify({ email: "otp.customer@example.com", type: "signup" }),
        })
      );
      expect(resend2.status).toBe(429);

      // Verify invalid OTP returns 401
      mockAuthFns.verifyOtp.mockResolvedValue({
        data: { user: null },
        error: { message: "Token has expired or is invalid" },
      });
      const failVerify = await verifyOtpPost(
        new NextRequest("http://localhost:3000/api/auth/otp/verify", {
          method: "POST",
          body: JSON.stringify({
            email: "otp.customer@example.com",
            token: "000000",
            type: "email",
          }),
        })
      );
      expect(failVerify.status).toBe(401);

      // Verify valid 8-digit OTP succeeds and assigns customer role only
      mockAuthFns.verifyOtp.mockResolvedValue({
        data: {
          user: {
            id: "11111111-1111-4111-8111-111111111111",
            email: "otp.customer@example.com",
            user_metadata: { full_name: "OTP Customer" },
          },
        },
        error: null,
      });
      const okVerify = await verifyOtpPost(
        new NextRequest("http://localhost:3000/api/auth/otp/verify", {
          method: "POST",
          body: JSON.stringify({
            email: "otp.customer@example.com",
            token: "48291307",
            type: "email",
          }),
        })
      );
      expect(okVerify.status).toBe(200);
      const okJson = await okVerify.json();
      expect(okJson.data.verified).toBe(true);
      expect(okJson.data.user.roles).toEqual(["customer"]);

      // Backwards-compatible 6-digit OTP also passes validation if configured
      const okVerify6 = await verifyOtpPost(
        new NextRequest("http://localhost:3000/api/auth/otp/verify", {
          method: "POST",
          body: JSON.stringify({
            email: "otp.customer@example.com",
            token: "482913",
            type: "email",
          }),
        })
      );
      expect(okVerify6.status).toBe(200);

      // Forgot & reset password calls native Supabase APIs
      mockAuthFns.resetPasswordForEmail.mockResolvedValue({ error: null });
      const fpRes = await forgotPost(
        new NextRequest("http://localhost:3000/api/auth/forgot-password", {
          method: "POST",
          body: JSON.stringify({ email: "otp.customer@example.com" }),
        })
      );
      expect(fpRes.status).toBe(200);
      expect(mockAuthFns.resetPasswordForEmail).toHaveBeenCalled();

      mockAuthFns.verifyOtp.mockResolvedValue({
        data: { user: { id: "11111111-1111-4111-8111-111111111111" } },
        error: null,
      });
      mockAuthFns.getUser.mockResolvedValue({
        data: { user: { id: "11111111-1111-4111-8111-111111111111" } },
      });
      mockAuthFns.updateUser.mockResolvedValue({ error: null });
      const rpRes = await resetPost(
        new NextRequest("http://localhost:3000/api/auth/reset-password", {
          method: "POST",
          body: JSON.stringify({
            email: "otp.customer@example.com",
            token: "65432109",
            password: "NewStrongPassword!99",
          }),
        })
      );
      expect(rpRes.status).toBe(200);
      expect(mockAuthFns.updateUser).toHaveBeenCalledWith({ password: "NewStrongPassword!99" });

      // In local-pg mode without Supabase keys, OTP endpoints honestly return 503
      process.env.SWARNABHUMI_BACKEND_MODE = "local-pg";
      const localOtpRes = await sendOtpPost(
        new NextRequest("http://localhost:3000/api/auth/otp/send", {
          method: "POST",
          body: JSON.stringify({ email: "otp.customer@example.com", mode: "login" }),
        })
      );
      expect(localOtpRes.status).toBe(503);
    } finally {
      setEmailTransporterForTests(null);
      process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevAnon;
      process.env.SUPABASE_SERVICE_ROLE_KEY = prevSvc;
      process.env.SWARNABHUMI_BACKEND_MODE = prevMode;
    }
  });
});
