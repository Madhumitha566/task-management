import { useEffect, useState } from "react";
import { useAuth } from "../context/Authcontext";

const ROLE_BADGE_STYLES = {
  admin: "bg-purple-50 text-purple-700 border-purple-200",
  manager: "bg-indigo-50 text-indigo-700 border-indigo-200",
  member: "bg-slate-100 text-slate-700 border-slate-200",
};

export default function Manager() {
  const { authFetch, user, logout } = useAuth();
  const [users, setUsers] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const data = await authFetch("/");
        if (active) setUsers(data.users || []);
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

  const roleCounts = users.reduce((acc, u) => {
    acc[u.role] = (acc[u.role] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-10 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 truncate">
              Manager Dashboard
            </h2>
            {user?.name && (
              <span className="hidden sm:inline-flex items-center rounded-full bg-indigo-50 border border-indigo-200 px-3 py-0.5 text-xs font-medium text-indigo-700">
                {user.name}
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

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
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

        {/* Summary Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Total Users</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">
              {users.length}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Admins</p>
            <p className="text-2xl font-bold text-purple-700 mt-1">
              {roleCounts.admin || 0}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Managers</p>
            <p className="text-2xl font-bold text-indigo-700 mt-1">
              {roleCounts.manager || 0}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Members</p>
            <p className="text-2xl font-bold text-slate-700 mt-1">
              {roleCounts.member || 0}
            </p>
          </div>
        </section>

        {/* Read-Only Directory Table */}
        <section className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Team Directory
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Read-only view of accounts in your workspace
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3.5">Name</th>
                  <th className="px-6 py-3.5">Email</th>
                  <th className="px-6 py-3.5">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-6 py-10 text-center text-slate-500"
                    >
                      Loading team directory...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-6 py-10 text-center text-slate-500"
                    >
                      No users found.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const id = u._id || u.id;
                    const badgeStyle =
                      ROLE_BADGE_STYLES[u.role] || ROLE_BADGE_STYLES.member;

                    return (
                      <tr
                        key={id}
                        className="hover:bg-slate-50/70 transition-colors"
                      >
                        <td className="px-6 py-4 font-medium text-slate-900 whitespace-nowrap">
                          {u.name}
                        </td>
                        <td className="px-6 py-4 text-slate-600 whitespace-nowrap">
                          {u.email}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${badgeStyle}`}
                          >
                            {u.role}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}