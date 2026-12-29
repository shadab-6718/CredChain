import React, { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "../services/supabase";
import { UserProfile, UserRole } from "../types";
import { setAuthToken, apiService } from "../services/api";

interface AuthContextType {
  user: UserProfile | null;
  role: UserRole;
  loading: boolean;
  signInWithEmail: (email: string, password?: string, role?: UserRole, organization?: string) => Promise<void>;
  signInWithGoogle: (role?: UserRole, organization?: string, customEmail?: string, customName?: string) => Promise<void>;
  signInWithGithub: (role?: UserRole) => Promise<void>;
  signUpWithEmail: (email: string, password?: string, fullName?: string, role?: UserRole, organization?: string) => Promise<void>;
  signIn: (email: string, password?: string, role?: UserRole, organization?: string) => Promise<void>;
  signUp: (email: string, password?: string, metadata?: any) => Promise<void>;
  signInWithOAuth: (provider: "google" | "github", role?: UserRole, organization?: string, customEmail?: string, customName?: string) => Promise<void>;
  signOut: () => Promise<void>;
  switchDemoRole: (role: UserRole) => void;
  updateUserProfile: (updates: Partial<UserProfile>) => void;
}

export const ADMIN_CREDENTIALS = {
  email: "shadabhussain@kitss.edu.in",
  password: "Shadab@212",
};

export const isAdminEmail = (email?: string | null): boolean => {
  return !!email && email.trim().toLowerCase() === "shadabhussain@kitss.edu.in";
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem("credchain_user") || localStorage.getItem("credchain_demo_user");
    if (!saved) return null;
    try {
      const parsed: UserProfile = JSON.parse(saved);
      if (parsed && isAdminEmail(parsed.email)) {
        parsed.role = "admin";
        parsed.organization = parsed.organization || "Central Accreditation & Governance Board (KITS)";
        localStorage.setItem("credchain_user", JSON.stringify(parsed));
      }
      return parsed;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);

  useEffect(() => {
    const initAuth = async () => {
      try {
        const savedRole = (localStorage.getItem("credchain_selected_role") as UserRole) || null;
        const savedOrg = localStorage.getItem("credchain_selected_org") || undefined;

        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          setIsDemoMode(false);
          const email = session.user.email || "";
          const activeRole: UserRole = isAdminEmail(email)
            ? "admin"
            : (savedRole || (session.user.user_metadata?.role as UserRole) || "holder");
          setAuthToken(session.access_token, activeRole, session.user.id);

          const sessionFullName =
            session.user.user_metadata?.full_name ||
            session.user.user_metadata?.name ||
            email.split("@")[0] ||
            "User";

          const fallbackProfile: UserProfile = {
            id: session.user.id,
            email,
            full_name: sessionFullName,
            role: activeRole,
            organization: savedOrg || session.user.user_metadata?.organization || "",
          };

          let currentProfile: UserProfile = fallbackProfile;
          try {
            if (savedRole && !isAdminEmail(email)) {
              const updateRes = await apiService.updateProfileRole(savedRole, savedOrg, sessionFullName);
              if (updateRes?.profile) currentProfile = updateRes.profile;
            } else {
              const res = await apiService.getProfile();
              if (res?.profile) currentProfile = res.profile;
            }
          } catch {
            currentProfile = fallbackProfile;
          }

          if (!currentProfile || !currentProfile.id) {
            currentProfile = fallbackProfile;
          }

          currentProfile = {
            ...currentProfile,
            id: currentProfile.id || session.user.id,
            email: currentProfile.email || email,
            full_name:
              currentProfile.full_name && currentProfile.full_name !== "User"
                ? currentProfile.full_name
                : sessionFullName,
          };

          if (isAdminEmail(currentProfile.email)) {
            currentProfile.role = "admin";
            currentProfile.organization = currentProfile.organization || "Central Accreditation & Governance Board (KITS)";
          }

          if (currentProfile.role === "issuer" && currentProfile.organization) {
            try {
              await apiService.registerInstitution({ name: currentProfile.organization, email });
            } catch (err) {
              console.warn("Institution registration could not be synced:", err);
            }
          }

          setUser(currentProfile);
          localStorage.setItem("credchain_user", JSON.stringify(currentProfile));
        } else if (user) {
          const activeRole: UserRole = isAdminEmail(user.email)
            ? "admin"
            : (savedRole || user.role || "holder");
          const updated = {
            ...user,
            role: activeRole,
            organization: isAdminEmail(user.email)
              ? (user.organization || "Central Accreditation & Governance Board (KITS)")
              : user.organization,
          };
          setUser(updated);
          localStorage.setItem("credchain_user", JSON.stringify(updated));
          setAuthToken(undefined, activeRole, user.id);
        }
      } catch (err) {
        console.warn("Supabase Auth session check:", err);
      } finally {
        setLoading(false);
      }
    };

    initAuth();

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      // Supabase auth callbacks hold the auth lock. Run database work after it is released.
      setTimeout(() => { void (async () => {
      if (session?.user) {
        setIsDemoMode(false);
        const savedRole = (localStorage.getItem("credchain_selected_role") as UserRole) || null;
        const savedOrg = localStorage.getItem("credchain_selected_org") || undefined;
        const email = session.user.email || "";
        const activeRole: UserRole = isAdminEmail(email)
          ? "admin"
          : (savedRole || (session.user.user_metadata?.role as UserRole) || "holder");

        const sessionFullName =
          session.user.user_metadata?.full_name ||
          session.user.user_metadata?.name ||
          email.split("@")[0] ||
          "User";

        setAuthToken(session.access_token, activeRole, session.user.id);
        const fallbackProfile: UserProfile = {
          id: session.user.id,
          email,
          full_name: sessionFullName,
          role: activeRole,
          organization: savedOrg || session.user.user_metadata?.organization || "",
        };

        let profileToSet: UserProfile = fallbackProfile;
        try {
          if (savedRole && !isAdminEmail(email)) {
            const updateRes = await apiService.updateProfileRole(savedRole, savedOrg, sessionFullName);
            if (updateRes?.profile) profileToSet = updateRes.profile;
          } else {
            const res = await apiService.getProfile();
            if (res?.profile) profileToSet = res.profile;
          }
        } catch {
          profileToSet = fallbackProfile;
        }

        if (!profileToSet || !profileToSet.id) profileToSet = fallbackProfile;
        profileToSet = {
          ...profileToSet,
          id: profileToSet.id || session.user.id,
          email: profileToSet.email || email,
          full_name:
            profileToSet.full_name && profileToSet.full_name !== "User"
              ? profileToSet.full_name
              : sessionFullName,
        };
        if (isAdminEmail(profileToSet.email)) profileToSet.role = "admin";
        if (profileToSet.role === "issuer" && profileToSet.organization) {
          try {
            await apiService.registerInstitution({ name: profileToSet.organization, email });
          } catch (err) {
            console.warn("Institution registration could not be synced:", err);
          }
        }
        setUser(profileToSet);
        localStorage.setItem("credchain_user", JSON.stringify(profileToSet));
      } else {
        if (!isDemoMode && !localStorage.getItem("credchain_user")) {
          setUser(null);
          setAuthToken(undefined);
        }
      }
      })(); }, 0);
    });

    return () => {
      authListener?.subscription.unsubscribe();
    };
  }, []);

  const switchDemoRole = async (_role: UserRole) => {
    // Demo role switching removed: users must sign in with real accounts.
  };

  const signInWithEmail = async (
    email: string,
    password?: string,
    role: UserRole = "holder",
    organization?: string
  ) => {
    setLoading(true);
    try {
      const cleanEmail = email.trim();
      if (!cleanEmail) {
        throw new Error("Please enter your email address.");
      }

      // Admin login check
      if (isAdminEmail(cleanEmail)) {
        if (password !== ADMIN_CREDENTIALS.password) {
          throw new Error("Invalid administrator password.");
        }
        const adminProfile: UserProfile = {
          id: "00000000-0000-0000-0000-000000000000",
          full_name: "Shadab Hussain",
          email: ADMIN_CREDENTIALS.email,
          role: "admin",
          wallet_address: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
          organization: "Central Accreditation & Governance Board (KITS)",
        };
        setIsDemoMode(false);
        localStorage.setItem("credchain_selected_role", "admin");
        localStorage.setItem("credchain_user", JSON.stringify(adminProfile));
        setUser(adminProfile);
        setAuthToken(undefined, "admin", adminProfile.id);
        return;
      }

      if (!password || !password.trim()) {
        throw new Error("Please enter your password.");
      }

      localStorage.setItem("credchain_selected_role", role);
      if (organization) localStorage.setItem("credchain_selected_org", organization);

      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error || !data.session) {
        const msg = error?.message || "";
        if (msg.toLowerCase().includes("email not confirmed")) {
          throw new Error("Please confirm your email address first before logging in.");
        }
        throw new Error("Account not found or invalid credentials. If this is a new account, please sign up first and then log in.");
      }

      setIsDemoMode(false);
      setAuthToken(data.session.access_token, role, data.session.user.id);

      const metaFullName =
        data.session.user.user_metadata?.full_name ||
        data.session.user.user_metadata?.name ||
        cleanEmail.split("@")[0];

      try {
        const updateRes = await apiService.updateProfileRole(role, organization, metaFullName);
        if (updateRes?.profile) {
          if (updateRes.profile.role === "issuer" && updateRes.profile.organization) {
            await apiService.registerInstitution({ name: updateRes.profile.organization, email: cleanEmail });
          }
          const mergedProfile: UserProfile = {
            ...updateRes.profile,
            email: data.session.user.email || cleanEmail,
            full_name: updateRes.profile.full_name || metaFullName,
          };
          setUser(mergedProfile);
          localStorage.setItem("credchain_user", JSON.stringify(mergedProfile));
          return;
        }
      } catch (syncErr) {
        console.warn("Backend updateProfileRole sync warning:", syncErr);
      }

      const { profile } = await apiService.getProfile().catch(() => ({
        profile: {
          id: data.session.user.id,
          email: data.session.user.email || cleanEmail,
          full_name: metaFullName,
          role,
          organization: organization || data.session.user.user_metadata?.organization || "",
        },
      }));
      const finalProfile: UserProfile = {
        ...profile,
        email: data.session.user.email || cleanEmail,
        full_name: profile?.full_name || metaFullName,
        role,
        ...(organization ? { organization } : {}),
      };
      setUser(finalProfile);
      localStorage.setItem("credchain_user", JSON.stringify(finalProfile));
    } finally {
      setLoading(false);
    }
  };

  const signInWithGoogle = async (
    role: UserRole = "holder",
    organization?: string,
    _customEmail?: string,
    _customName?: string
  ) => {
    localStorage.setItem("credchain_selected_role", role);
    if (organization) localStorage.setItem("credchain_selected_org", organization);

    const redirectUrl =
      role === "issuer"
        ? `${window.location.origin}/issuer`
        : role === "verifier"
        ? `${window.location.origin}/verify`
        : `${window.location.origin}/wallet`;

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: redirectUrl,
        queryParams: {
          access_type: "offline",
          prompt: "select_account",
        },
      },
    });
    if (error) throw error;
  };


  const signInWithGithub = async (role: UserRole = "holder") => {
    localStorage.setItem("credchain_selected_role", role);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "github",
      options: {
        redirectTo: `${window.location.origin}/login`,
      },
    });
    if (error) throw error;
  };

  const signUpWithEmail = async (
    email: string,
    password?: string,
    fullName?: string,
    role: UserRole = "holder",
    organization?: string
  ) => {
    setLoading(true);
    try {
      if (!password || !password.trim()) {
        throw new Error("Password is required to create an account.");
      }
      const cleanEmail = email.trim();
      const resolvedName = fullName?.trim() || organization?.trim() || cleanEmail.split("@")[0];

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/${role}`,
          data: {
            full_name: resolvedName,
            role,
            organization: organization || "",
          },
        },
      });
      if (error) throw error;

      // Send branded Account Activation email via CredChain SMTP Edge Function
      try {
        await supabase.functions.invoke("notify-account-created", {
          body: {
            email: cleanEmail,
            fullName: resolvedName,
            role,
            redirectTo: `${window.location.origin}/auth/${role}`,
          },
        });
      } catch (emailErr) {
        console.warn("Account activation email notification notice:", emailErr);
      }

      // Register institution as PENDING if signing up as an issuer
      if (data.session && role === "issuer" && (organization || resolvedName)) {
        try {
          await apiService.registerInstitution({
            name: organization || resolvedName,
            email: cleanEmail,
          });
        } catch {}
      }

      // If Supabase returned an active session, sign out so user explicitly logs in, or keep?
      // User requested: "if it is new account ask them to sign up first and then log in"
      if (data.session) {
        try {
          await supabase.auth.signOut();
        } catch {}
      }
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch {}
    localStorage.removeItem("credchain_user");
    localStorage.removeItem("credchain_demo_user");
    localStorage.removeItem("credchain_selected_role");
    localStorage.removeItem("credchain_selected_org");
    setUser(null);
    setAuthToken(undefined);
  };

  const signIn = async (
    email: string,
    password?: string,
    role: UserRole = "holder",
    organization?: string
  ) => {
    return signInWithEmail(email, password, role, organization);
  };

  const signUp = async (email: string, password?: string, metadata?: any) => {
    const role: UserRole = metadata?.role || "holder";
    const fullName: string = metadata?.full_name || metadata?.organization || email.split("@")[0];
    const org: string = metadata?.organization || "";
    return signUpWithEmail(email, password, fullName, role, org);
  };

  const signInWithOAuth = async (
    provider: "google" | "github",
    role: UserRole = "holder",
    organization?: string,
    customEmail?: string,
    customName?: string
  ) => {
    if (provider === "google") {
      return signInWithGoogle(role, organization, customEmail, customName);
    }
    return signInWithGithub(role);
  };

  const updateUserProfile = (updates: Partial<UserProfile>) => {
    setUser((prev) => {
      if (!prev) return null;
      const updated = { ...prev, ...updates };
      localStorage.setItem("credchain_demo_user", JSON.stringify(updated));
      return updated;
    });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role || "holder",
        loading,
        signInWithEmail,
        signInWithGoogle,
        signInWithGithub,
        signUpWithEmail,
        signIn,
        signUp,
        signInWithOAuth,
        signOut,
        switchDemoRole,
        updateUserProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
};
