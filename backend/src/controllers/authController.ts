import { Request, Response } from "express";
import { SupabaseService } from "../services/supabaseService";

export class AuthController {
  public static async getProfile(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }

      const profile = await SupabaseService.getProfile(req.user.id);
      res.json({
        profile: profile || req.user,
      });
    } catch (error: any) {
      res.status(500).json({ error: "Internal Server Error", message: error.message });
    }
  }

  public static async listVerifiers(req: Request, res: Response): Promise<void> {
    try {
      const verifiers = await SupabaseService.getAllVerifiers();
      res.json({ verifiers });
    } catch (error: any) {
      res.status(500).json({ error: "Failed to fetch verifiers", message: error.message });
    }
  }

  public static async listHolders(req: Request, res: Response): Promise<void> {
    try {
      const holders = await SupabaseService.getAllHolders();
      res.json({ holders });
    } catch (error: any) {
      res.status(500).json({ error: "Failed to fetch holders", message: error.message });
    }
  }

  public static async saveGoogleUser(req: Request, res: Response): Promise<void> {
    try {
      const { email, fullName, role, organization, walletAddress } = req.body;
      if (!email || !fullName || !role) {
        res.status(400).json({ error: "Missing required fields (email, fullName, role)" });
        return;
      }
      const profile = await SupabaseService.saveGoogleUser({
        email,
        fullName,
        role,
        organization,
        walletAddress,
      });
      res.json({ success: true, profile });
    } catch (error: any) {
      res.status(500).json({ error: "Failed to save Google profile", message: error.message });
    }
  }

  public static async updateRole(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      const { role, organization, fullName } = req.body;
      if (!role || !["issuer", "holder", "verifier"].includes(role)) {
        res.status(400).json({ error: "Invalid role specified. Must be 'issuer', 'holder', or 'verifier'." });
        return;
      }

      const updated = await SupabaseService.updateProfileRole(
        req.user.id,
        role,
        organization,
        fullName
      );

      req.user.role = role;
      if (organization) req.user.organization = organization;
      if (fullName) req.user.full_name = fullName;

      res.json({ success: true, profile: updated });
    } catch (error: any) {
      res.status(500).json({ error: "Failed to update role", message: error.message });
    }
  }

  public static async listInstitutions(req: Request, res: Response): Promise<void> {
    try {
      const institutions = await SupabaseService.listInstitutions();
      res.json({ institutions });
    } catch (error: any) {
      res.status(500).json({ error: "Failed to list institutions", message: error.message });
    }
  }

  public static async registerInstitution(req: Request, res: Response): Promise<void> {
    try {
      const { id, name, email, category, governingBody, status } = req.body;
      if (!name || !name.trim()) {
        res.status(400).json({ error: "Institution name is required" });
        return;
      }
      const isAdmin =
        req.user?.role === "admin" ||
        req.user?.email?.toLowerCase() === "shadabhussain@kitss.edu.in";

      const institution = await SupabaseService.registerInstitution({
        id,
        name,
        email: email || req.user?.email,
        category,
        governingBody,
        status: isAdmin && status ? status : "PENDING",
      });
      res.status(201).json({ success: true, institution });
    } catch (error: any) {
      res.status(500).json({ error: "Failed to register institution", message: error.message });
    }
  }

  public static async updateInstitutionStatus(req: Request, res: Response): Promise<void> {
    try {
      const isAdmin =
        req.user?.role === "admin" ||
        req.user?.email?.toLowerCase() === "shadabhussain@kitss.edu.in";
      if (!isAdmin) {
        res.status(403).json({ error: "Forbidden: Admin access required" });
        return;
      }

      const { id } = req.params;
      const { status } = req.body;
      if (!["PENDING", "ACCREDITED", "SUSPENDED"].includes(status)) {
        res.status(400).json({ error: "Invalid status. Must be PENDING, ACCREDITED, or SUSPENDED." });
        return;
      }

      const updated = await SupabaseService.updateInstitutionStatus(decodeURIComponent(id), status);
      if (!updated) {
        res.status(404).json({ error: "Institution not found" });
        return;
      }
      res.json({ success: true, institution: updated });
    } catch (error: any) {
      res.status(500).json({ error: "Failed to update institution status", message: error.message });
    }
  }
}

