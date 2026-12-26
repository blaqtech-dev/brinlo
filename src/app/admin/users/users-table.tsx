
"use client";

import { useMemo, useState } from "react";
import { Search, ChevronLeft, ChevronRight, Users } from "lucide-react";
import { useRouter } from "next/navigation";
type Student = {
  id: string;
  name: string;
  email: string;
  plan: string;
  xp: number;
  joined: string;
  lastActive: string;
  status: string;
};

export default function UsersTable({
  students,
}: {
  students: Student[];
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [planFilter, setPlanFilter] = useState("all");
  const [page, setPage] = useState(1);

  const pageSize = 10;

  const router = useRouter();

  const filteredStudents = useMemo(() => {
    return students.filter((student) => {
      const matchesSearch =
        student.name.toLowerCase().includes(search.toLowerCase()) ||
        student.email.toLowerCase().includes(search.toLowerCase());

      const matchesStatus =
        statusFilter === "all" || student.status === statusFilter;

      const matchesPlan =
        planFilter === "all" || student.plan === planFilter;

      return matchesSearch && matchesStatus && matchesPlan;
    });
  }, [students, search, statusFilter, planFilter]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredStudents.length / pageSize)
  );

  const currentPage = Math.min(page, totalPages);

  const paginatedStudents = filteredStudents.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  function resetPage() {
    setPage(1);
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <div className="border-b border-gray-100 p-5">
        <div className="mb-4">
          <h3 className="font-semibold text-gray-900">All Students</h3>
          <p className="mt-1 text-xs text-gray-500">
            {filteredStudents.length} student
            {filteredStudents.length === 1 ? "" : "s"} found
          </p>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row">
          <div className="relative flex-1">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                resetPage();
              }}
              placeholder="Search by name or email..."
              className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-9 pr-4 text-sm outline-none transition focus:border-[#302B85] focus:bg-white"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              resetPage();
            }}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none focus:border-[#302B85]"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>

          <select
            value={planFilter}
            onChange={(event) => {
              setPlanFilter(event.target.value);
              resetPage();
            }}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none focus:border-[#302B85]"
          >
            <option value="all">All plans</option>
            <option value="Free">Free</option>
            <option value="Pro">Pro</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[850px] text-left">
          <thead className="bg-gray-50/80 text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-5 py-4 font-semibold">Student</th>
              <th className="px-5 py-4 font-semibold">Plan</th>
              <th className="px-5 py-4 font-semibold">Total XP</th>
              <th className="px-5 py-4 font-semibold">Joined</th>
              <th className="px-5 py-4 font-semibold">Last Active</th>
              <th className="px-5 py-4 font-semibold">Status</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-100">
            {paginatedStudents.map((student) => (
             <tr
  key={student.id}
  onClick={() => router.push(`/admin/users/${student.id}`)}
  className="cursor-pointer transition hover:bg-indigo-50/50"
  title="View student details"
>
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#302B85]/10 text-sm font-bold text-[#302B85]">
                      {(student.name || student.email || "S")
                        .charAt(0)
                        .toUpperCase()}
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">
                        {student.name}
                      </p>
                      <p className="text-xs text-gray-500">
                        {student.email}
                      </p>
                    </div>
                  </div>
                </td>

                <td className="px-5 py-4">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      student.plan === "Pro"
                        ? "bg-violet-50 text-violet-700"
                        : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {student.plan}
                  </span>
                </td>

                <td className="px-5 py-4 text-sm font-semibold text-gray-700">
                  {student.xp.toLocaleString("en-NG")}
                </td>

                <td className="px-5 py-4 text-sm text-gray-600">
                  {student.joined}
                </td>

                <td className="px-5 py-4 text-sm text-gray-600">
                  {student.lastActive}
                </td>

                <td className="px-5 py-4">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      student.status === "suspended"
                        ? "bg-red-50 text-red-700"
                        : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {student.status === "suspended" ? "Suspended" : "Active"}
                  </span>
                </td>
              </tr>
            ))}

            {paginatedStudents.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-16 text-center">
                  <Users className="mx-auto mb-3 text-gray-300" size={30} />
                  <p className="font-medium text-gray-700">
                    No students found
                  </p>
                  <p className="mt-1 text-sm text-gray-400">
                    Try changing your search or filters.
                  </p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-3 border-t border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-gray-500">
          {filteredStudents.length === 0
            ? "Showing 0 students"
            : `Showing ${(currentPage - 1) * pageSize + 1}–${Math.min(
                currentPage * pageSize,
                filteredStudents.length
              )} of ${filteredStudents.length} students`}
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={currentPage === 1}
            onClick={() => setPage((previous) => previous - 1)}
            className="flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft size={15} />
            Previous
          </button>

          <span className="px-2 text-xs text-gray-500">
            Page {currentPage} of {totalPages}
          </span>

          <button
            type="button"
            disabled={currentPage === totalPages || filteredStudents.length === 0}
            onClick={() => setPage((previous) => previous + 1)}
            className="flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
            <ChevronRight size={15} />
          </button>
        </div>
      </div>
    </section>
  );
}
