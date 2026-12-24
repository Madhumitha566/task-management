import { useEffect, useState } from "react";
import { useAuth } from "../context/Authcontext";

const ROLE_BADGE_STYLES = {
  admin: "bg-purple-50 text-purple-700 border-purple-200",
  manager: "bg-indigo-50 text-indigo-700 border-indigo-200",
  member: "bg-slate-100 text-slate-700 border-slate-200",
};

export default function Member() {
  const { authFetch, logout } = useAuth();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const data = await authFetch("/me");
        if (active) setProfile(data.user);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [authFetch]);

  const initials = profile?.name
    ? profile.name
        .trim()
        .split(/\s+/)
        .map((part) => part[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "?";

  const badgeStyle =
    ROLE_BADGE_STYLES[profile?.role] || ROLE_BADGE_STYLES.member;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-10 bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 truncate">
              Member Workspace
            </h2>
            {profile?.role && (
              <span
                className={`hidden sm:inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${badgeStyle}`}
              >
                {profile.role}
              </span>
            )}
          </div>
          <button
            onClick={logout}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition cursor-pointer"
          >
            Logout
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        {/* Error Alert */}
        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex items-center justify-between gap-4"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError("")}
              className="text-xs font-semibold text-red-800 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Profile Card */}
        <section className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          {loading ? (
            <div className="px-6 py-14 text-center text-sm text-slate-500">
              Loading your profile...
            </div>
          ) : profile ? (
            <>
              <div className="px-6 py-6 border-b border-slate-200 flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl bg-indigo-600 text-white flex items-center justify-center text-lg font-bold shadow-sm shrink-0">
                  {initials}
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-semibold text-slate-900 truncate">
                    {profile.name}
                  </h3>
                  <p className="text-sm text-slate-500 truncate">
                    {profile.email}
                  </p>
                </div>
              </div>

              <dl className="divide-y divide-slate-100">
                <div className="px-6 py-4 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4">
                  <dt className="text-sm font-medium text-slate-500">Name</dt>
                  <dd className="text-sm text-slate-900 sm:col-span-2 font-medium">
                    {profile.name}
                  </dd>
                </div>

                <div className="px-6 py-4 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4">
                  <dt className="text-sm font-medium text-slate-500">Email</dt>
                  <dd className="text-sm text-slate-700 sm:col-span-2">
                    {profile.email}
                  </dd>
                </div>

                <div className="px-6 py-4 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 items-center">
                  <dt className="text-sm font-medium text-slate-500">Role</dt>
                  <dd className="sm:col-span-2">
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${badgeStyle}`}
                    >
                      {profile.role}
                    </span>
                  </dd>
                </div>
              </dl>
            </>
          ) : (
            <div className="px-6 py-14 text-center text-sm text-slate-500">
              No profile data available.
            </div>
          )}
        </section>
      </main>
    </div>
  );
}