import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, UserCheck, UserX, X } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/services/api';

interface Employee {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
  department: string | null;
  designation: string | null;
  isActive: boolean;
  roles: string[];
}

interface RoleItem {
  id: string;
  name: string;
}

export function EmployeesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [department, setDepartment] = useState('');
  const [designation, setDesignation] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<string[]>(['SALES']);

  const { data: usersData, isLoading } = useQuery({
    queryKey: ['users', search],
    queryFn: async () => {
      const res = await api.get<{ items: Employee[] }>('/users', {
        params: { search: search || undefined, limit: 50 },
      });
      return res.data;
    },
  });

  const { data: rolesData } = useQuery({
    queryKey: ['roles'],
    queryFn: async () => {
      const res = await api.get<RoleItem[]>('/roles');
      return res.data;
    },
  });

  const openCreateModal = () => {
    setEditingEmployee(null);
    setFormError(null);
    setEmail('');
    setPassword('');
    setFirstName('');
    setLastName('');
    setEmployeeCode('');
    setDepartment('');
    setDesignation('');
    setSelectedRoles(['SALES']);
    setModalOpen(true);
  };

  const openEditModal = (emp: Employee) => {
    setEditingEmployee(emp);
    setFormError(null);
    setEmail(emp.email);
    setPassword('');
    setFirstName(emp.firstName);
    setLastName(emp.lastName);
    setEmployeeCode(emp.employeeCode);
    setDepartment(emp.department ?? '');
    setDesignation(emp.designation ?? '');
    setSelectedRoles(emp.roles);
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editingEmployee) {
        await api.patch(`/users/${editingEmployee.id}`, {
          firstName,
          lastName,
          department,
          designation,
          roleNames: selectedRoles,
        });
      } else {
        await api.post('/users', {
          email,
          password,
          firstName,
          lastName,
          employeeCode,
          department: department || undefined,
          designation: designation || undefined,
          roleNames: selectedRoles,
        });
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      setModalOpen(false);
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to save employee';
      setFormError(Array.isArray(msg) ? msg[0] : msg);
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: async (emp: Employee) => {
      const action = emp.isActive ? 'deactivate' : 'activate';
      await api.patch(`/users/${emp.id}/${action}`);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const toggleRole = (roleName: string) => {
    setSelectedRoles((prev) =>
      prev.includes(roleName) ? prev.filter((r) => r !== roleName) : [...prev, roleName],
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#172033]">Employees</h1>
          <p className="text-sm text-[#64748B]">
            Manage employee accounts, role assignments, and access status.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Add Employee
        </button>
      </div>

      {/* Search */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, or code..."
            className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E2E8F0] bg-[#F4F6FA] text-xs font-semibold uppercase text-[#64748B]">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Roles</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-[#64748B]">
                  Loading employees...
                </td>
              </tr>
            ) : (
              usersData?.items.map((emp) => (
                <tr key={emp.id} className="hover:bg-[#F4F6FA]/60">
                  <td className="px-4 py-3 font-mono text-xs text-[#172033]">
                    {emp.employeeCode}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#172033]">
                      {emp.firstName} {emp.lastName}
                    </p>
                    <p className="text-xs text-[#64748B]">{emp.email}</p>
                  </td>
                  <td className="px-4 py-3 text-[#64748B]">{emp.department || '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {emp.roles.map((r) => (
                        <span
                          key={r}
                          className="rounded bg-blue-50 px-2 py-0.5 text-xs font-medium text-[#2563EB]"
                        >
                          {r}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        emp.isActive
                          ? 'bg-green-50 text-[#16A36A]'
                          : 'bg-red-50 text-[#DC2626]'
                      }`}
                    >
                      {emp.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(emp)}
                      className="rounded border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#172033] hover:bg-[#F4F6FA]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActiveMutation.mutate(emp)}
                      className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium ${
                        emp.isActive
                          ? 'border-red-200 text-[#DC2626] hover:bg-red-50'
                          : 'border-green-200 text-[#16A36A] hover:bg-green-50'
                      }`}
                    >
                      {emp.isActive ? (
                        <>
                          <UserX className="h-3.5 w-3.5" />
                          Deactivate
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5" />
                          Activate
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 mb-4">
              <h3 className="text-base font-semibold text-[#172033]">
                {editingEmployee ? 'Edit Employee' : 'Add New Employee'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-[#64748B]">
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-[#172033] mb-1">First Name</label>
                <input
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#172033] mb-1">Last Name</label>
                <input
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
                />
              </div>

              {!editingEmployee && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[#172033] mb-1">Email</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#172033] mb-1">
                      Employee Code
                    </label>
                    <input
                      value={employeeCode}
                      onChange={(e) => setEmployeeCode(e.target.value)}
                      placeholder="EMP-006"
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-[#172033] mb-1">
                      Initial Password (min 8 chars)
                    </label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-[#172033] mb-1">Department</label>
                <input
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#172033] mb-1">Designation</label>
                <input
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-xs font-medium text-[#172033] mb-1.5">
                  Assigned Roles
                </label>
                <div className="flex flex-wrap gap-2">
                  {rolesData?.map((role) => (
                    <label
                      key={role.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedRoles.includes(role.name)}
                        onChange={() => toggleRole(role.name)}
                      />
                      {role.name}
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-sm text-[#172033]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending}
                className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saveMutation.isPending ? 'Saving...' : 'Save Employee'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
