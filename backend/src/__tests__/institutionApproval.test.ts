import request from "supertest";
import app from "../server";
import { SupabaseService } from "../services/supabaseService";
import { BlockchainService } from "../services/blockchainService";
import { EmailService } from "../services/emailService";

describe("Institution Approval Enforcement Before Credential Issuance", () => {
  const testIssuerId = "99999999-9999-9999-9999-999999999999";
  const testIssuerEmail = "registrar@test-approval.edu";
  const testOrgName = "Test Approval University";
  let institutionId: string;

  const validCredentialPayload = {
    credentialType: "Degree Certificate",
    documentName: "degree.pdf",
    pinataCid: "QmTestApprovalEnforcementCID12345678901234567890",
    documentHash: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    holderName: "Test Student",
    holderEmail: "student@test-approval.edu",
  };

  beforeAll(async () => {
    jest.spyOn(SupabaseService, "getAdminClient").mockReturnValue(null);

    await SupabaseService.saveGoogleUser({
      email: testIssuerEmail,
      fullName: testOrgName,
      role: "issuer",
      organization: testOrgName,
    });

    const inst = await SupabaseService.registerInstitution({
      name: testOrgName,
      email: testIssuerEmail,
      status: "PENDING",
    });
    institutionId = inst.id;

    jest.spyOn(SupabaseService, "getProfile").mockImplementation(async (userId: string) => {
      if (userId === testIssuerId) {
        return {
          id: testIssuerId,
          email: testIssuerEmail,
          full_name: testOrgName,
          role: "issuer",
          organization: testOrgName,
          wallet_address: "0x71C80F25A0B2C79b8aE133F2e41a94371fa7D619",
        };
      }
      return null;
    });

    jest.spyOn(SupabaseService, "getCredentialById").mockResolvedValue(null);
    jest.spyOn(SupabaseService, "insertCredential").mockImplementation(async (record: any) => record);
    jest.spyOn(SupabaseService, "addHistoryEvent").mockImplementation(async (event: any) => event);
    jest.spyOn(BlockchainService, "issueCredentialOnChain").mockResolvedValue({
      txHash: "0xmocktxhash123",
      isSimulated: true,
    } as any);
    jest.spyOn(EmailService, "sendCredentialIssuedEmail").mockResolvedValue({
      sent: false,
      holderLoginUrl: "http://localhost:5173/auth/holder",
    });
  });

  afterAll(() => {
    jest.restoreAllMocks();
  });

  it("should block a PENDING institution from issuing credentials with HTTP 403", async () => {
    await SupabaseService.updateInstitutionStatus(institutionId, "PENDING");

    const res = await request(app)
      .post("/api/credentials")
      .set("x-demo-role", "issuer")
      .set("x-demo-user-id", testIssuerId)
      .send(validCredentialPayload);

    expect(res.status).toBe(403);
    expect(res.body.error).toBe("Forbidden");
    expect(res.body.message).toBe(
      "Your institution is not accredited yet. Please wait for admin approval."
    );
  });

  it("should block a SUSPENDED institution from issuing credentials with HTTP 403", async () => {
    await SupabaseService.updateInstitutionStatus(institutionId, "SUSPENDED");

    const res = await request(app)
      .post("/api/credentials")
      .set("x-demo-role", "issuer")
      .set("x-demo-user-id", testIssuerId)
      .send(validCredentialPayload);

    expect(res.status).toBe(403);
    expect(res.body.error).toBe("Forbidden");
    expect(res.body.message).toBe(
      "Your institution is not accredited yet. Please wait for admin approval."
    );
  });

  it("should allow an ACCREDITED institution to issue credentials with HTTP 201", async () => {
    await SupabaseService.updateInstitutionStatus(institutionId, "ACCREDITED");

    const res = await request(app)
      .post("/api/credentials")
      .set("x-demo-role", "issuer")
      .set("x-demo-user-id", testIssuerId)
      .send(validCredentialPayload);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.credential).toBeDefined();
    expect(res.body.credential.status).toBe("PENDING");
  });

  it("should persist institution registration and status updates to Supabase institutions table when client is available", async () => {
    const upsertMock = jest.fn().mockReturnValue({
      select: jest.fn().mockReturnValue({
        single: jest.fn().mockResolvedValue({
          data: {
            id: "did:cred:persisted-college",
            name: "Persisted College",
            email: "admin@persisted.edu",
            category: "Higher Education / University",
            governing_body: "AICTE",
            status: "PENDING",
            credentials_issued: 0,
            registered_at: "2026-12-25",
          },
          error: null,
        }),
      }),
    });

    const updateMock = jest.fn().mockReturnValue({
      eq: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          single: jest.fn().mockResolvedValue({
            data: {
              id: "did:cred:persisted-college",
              name: "Persisted College",
              email: "admin@persisted.edu",
              category: "Higher Education / University",
              governing_body: "AICTE",
              status: "ACCREDITED",
              credentials_issued: 0,
              registered_at: "2026-12-25",
            },
            error: null,
          }),
        }),
      }),
    });

    const mockSupabaseClient = {
      from: jest.fn((table: string) => {
        if (table === "institutions") {
          return {
            upsert: upsertMock,
            update: updateMock,
            select: jest.fn().mockResolvedValue({ data: [], error: null }),
          };
        }
        return {
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockResolvedValue({ data: [], error: null }),
          }),
        };
      }),
    };

    jest.spyOn(SupabaseService, "getAdminClient").mockReturnValue(mockSupabaseClient as any);

    const registered = await SupabaseService.registerInstitution({
      name: "Persisted College",
      email: "admin@persisted.edu",
      governingBody: "AICTE",
      status: "PENDING",
    });

    expect(upsertMock).toHaveBeenCalled();
    expect(registered.status).toBe("PENDING");

    const updated = await SupabaseService.updateInstitutionStatus(registered.id, "ACCREDITED");
    expect(updateMock).toHaveBeenCalled();
    expect(updated?.status).toBe("ACCREDITED");
  });
});
