import request from "supertest";
import app from "../server";

describe("API CORS", () => {
  it("allows cross-origin PATCH requests for institution status updates", async () => {
    const response = await request(app)
      .options("/api/admin/institutions/test/status")
      .set("Origin", "https://example.com")
      .set("Access-Control-Request-Method", "PATCH")
      .set("Access-Control-Request-Headers", "content-type,authorization");

    expect(response.status).toBe(204);
    expect(response.headers["access-control-allow-methods"].split(",")).toContain("PATCH");
  });
});
