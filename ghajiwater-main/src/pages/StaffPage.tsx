import { Edit3, ShieldCheck, UserCheck, UserPlus, Trash2 } from "lucide-react";
import React, { useEffect, useState } from "react";
import { Modal, UserAvatar } from "../components/ui/Modal";
import { useFactory } from "../context/FactoryContext";
import { StaffMember, UserRole } from "../types";
import { getStaffMembers,
  createStaffMember, 
  updateStaffMember,
  deleteStaffMember,
  convertApiStaffToFrontend,
  } from "../services/api";

const ROLE_OPTIONS: { role: UserRole; label: string; department: string }[] = [
  {
    role: "owner",
    label: "Factory Owner & MD",
    department: "Executive Management",
  },
  {
    role: "manager",
    label: "Factory Manager",
    department: "Plant Operations",
  },
  {
    role: "accountant",
    label: "Accountant / Expense Officer",
    department: "Finance & Accounts",
  },
  {
    role: "supervisor",
    label: "Production Supervisor",
    department: "Filtration & Packaging Line",
  },
  {
    role: "dispatch",
    label: "Dispatch & Fleet Officer",
    department: "Logistics & Distribution",
  },
];

export const StaffPage: React.FC = () => {
  const { activeUser } = useFactory();

  const [backendStaff, setBackendStaff] = useState<StaffMember[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(true);
  const [staffError, setStaffError] = useState("");

  useEffect(()=>{
    async function loadStaff() {
      try {
        setLoadingStaff(true);
        setStaffError("");

        const apiRecords = await getStaffMembers();

        const convertedStaff = apiRecords.map(
          convertApiStaffToFrontend
        );

        setBackendStaff(convertedStaff);
      } catch(error) {
        console.error("Could not load staff:", error);
      setStaffError("Could not load staff records from the database.");
    } finally {
      setLoadingStaff(false);
    }
  }
      
    loadStaff();
  }, [])

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [name, setName] = useState("");
  const [role, setRole] = useState<UserRole>("supervisor");
  const [phone, setPhone] = useState("+234 80");
  const [email, setEmail] = useState("");
  const [loginUsername, setLoginUsername] = useState("");
  const [initialPassword, setInitialPassword] = useState("");
  const [status, setStatus] = useState<"active" | "on_leave">("active");

  const openAdd = () => {
    setEditingId(undefined);
    setName("");
    setRole("supervisor");
    setPhone("+234 80");
    setEmail("");
    setLoginUsername("");
    setInitialPassword("");
    setStatus("active");
    setModalOpen(true);
  };

  const openEdit = (m: StaffMember) => {
    setEditingId(m.id);
    setName(m.name);
    setRole(m.role);
    setPhone(m.phone);
    setEmail(m.email);
    setStatus(m.status);
    setModalOpen(true);
  };

  const handleDeleteStaff = async (member: StaffMember) => {
    const isBackendStaff = backendStaff.some((staff) => staff.id === member.id);

     if (!isBackendStaff) {
    alert("This is demo staff data, not a database account.");
    return;
  }

  const confirmed = window.confirm(
    `Are you sure you want to delete ${member.name}? This action cannot be undone.`
  );

  if (!confirmed) return;
  try {
    await deleteStaffMember(member.id);
    setBackendStaff((prevStaff) =>
      prevStaff.filter((staff) => staff.id !== member.id)
    );
    alert("Staff member deleted successfully.");
  }catch(e){
    console.error("Failed to delete staff member:", e);
    alert("Failed to delete staff member.");
  }
  }
  const displayedStaff = backendStaff;

  return (
    <div className="space-y-6">
      {/* Prototype Role Simulation Notice */}
      <div className="glass-panel rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-sky-500/12 text-sky-700 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Staff Directory &amp; User Accounts
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">Manage linked staff profiles and the login accounts used to access factory records.</p>
          </div>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl shadow-xs shrink-0 cursor-pointer whitespace-nowrap"
        >
          <UserPlus className="w-4 h-4" /> Add Staff Member
        </button>
      </div>

      {/* Staff Profiles Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {displayedStaff.map((member) => {
          const isCurrent = member.id === activeUser.id;
          return (
            <div
              key={member.id}
              className={`data-surface rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                isCurrent ? "ring-2 ring-sky-500/70" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar
                    name={member.name}
                    avatarUrl={member.avatarUrl}
                    sizeClass="w-11 h-11"
                  />
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 truncate">
                      {member.name}
                    </h3>
                    <div className="text-xs font-medium text-sky-700 truncate">
                      {member.roleLabel}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {member.department}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
  {/* Edit button */}
  <button
    type="button"
    onClick={() => openEdit(member)}
    className="p-1.5 text-slate-400 hover:text-sky-700 rounded-lg cursor-pointer"
    aria-label={`Edit ${member.name}`}
    title="Edit staff member"
  >
    <Edit3 className="w-4 h-4" />
  </button>

  {/* Delete button - only for Django records */}
  {backendStaff.some((staff) => staff.id === member.id) && (
    <button
      type="button"
      onClick={() => handleDeleteStaff(member)}
      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
      aria-label={`Delete ${member.name}`}
      title="Delete staff member"
    >
      <Trash2 className="w-4 h-4" />
    </button>
  )}
</div>
              </div>

              <div className="text-xs text-slate-600 space-y-1 pt-3 border-t border-slate-100">
                <div className="flex justify-between">
                  <span className="text-slate-400">Phone:</span>
                  <span className="font-mono">{member.phone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Email:</span>
                  <span className="truncate ml-2">{member.email}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Status:</span>
                  <span
                    className={`font-semibold ${
                      member.status === "active"
                        ? "text-teal-700"
                        : "text-amber-700"
                    }`}
                  >
                    {member.status === "active" ? "Active" : "On Leave"}
                  </span>
                </div>
              </div>

              
            </div>
          );
        })}
      </div>

      {/* Role Responsibility Reference Table */}
      <div className="data-surface rounded-2xl p-5 sm:p-6">
        <h3 className="text-sm font-bold text-slate-900 mb-3">
          Factory Role Workflow Responsibilities
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 pr-4">Role</th>
                <th className="py-2.5 px-3">Primary Modules</th>
                <th className="py-2.5 pl-3">Expense Governance Authority</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-slate-900">
                  Owner
                </td>
                <td className="py-2.5 px-3">
                  Full Dashboard, P&amp;L Reports, Settings, Staff Management
                </td>
                <td className="py-2.5 pl-3">
                  Approves high-value expenses above threshold (cannot approve
                  own submissions)
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-slate-900">
                  Factory Manager
                </td>
                <td className="py-2.5 px-3">
                  Purchases, Stock Reconciliations, Fleet Overrides, Sales
                </td>
                <td className="py-2.5 pl-3">
                  Approves vouchers up to configured manager limit (cannot
                  approve own)
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-slate-900">
                  Accountant / Expense Officer
                </td>
                <td className="py-2.5 px-3">
                  Expenses, Petty Cash, Wage Payouts, Debt Settlements, Cash
                  Flow
                </td>
                <td className="py-2.5 pl-3">
                  Reviews vouchers up to limit &amp; marks approved expenses as
                  Paid
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-slate-900">
                  Production Supervisor
                </td>
                <td className="py-2.5 px-3">
                  Production Batches, Film Issuance, Packing Sessions
                </td>
                <td className="py-2.5 pl-3">
                  Submits maintenance/consumable claims; cannot approve vouchers
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-semibold text-slate-900">
                  Truck Driver / Dispatch Officer
                </td>
                <td className="py-2.5 px-3">
                  Truck Dispatches, Waybill &amp; Return Reconciliations
                </td>
                <td className="py-2.5 pl-3">
                  Submits route diesel &amp; repair claims; cannot approve
                  vouchers
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Staff Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? "Edit Staff Profile" : "Add Factory Staff Member"}
        maxWidthClass="max-w-md"
      >
        {/* <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            const roleMeta =
              ROLE_OPTIONS.find((r) => r.role === role) ?? ROLE_OPTIONS[0];
            const existing = state.staff.find((s) => s.id === editingId);
            saveStaffMember({
              id: editingId,
              name: name.trim(),
              role,
              roleLabel: roleMeta.label,
              department: roleMeta.department,
              phone: phone.trim(),
              email:
                email.trim() ||
                `${name.trim().toLowerCase().replace(/\s+/g, ".")}@Anasamng.demo`,
              status,
              joinedDate: existing?.joinedDate || "2026-10-27",
              avatarUrl: existing?.avatarUrl,
            });
            setModalOpen(false);
          }}
          className="space-y-3 text-xs"
        >
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Full Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Folake Adenuga"
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
              required
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Role
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r.role} value={r.role}>
                  {r.label} ({r.department})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Phone Number
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
                required
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as "active" | "on_leave")
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
              >
                <option value="active">Active</option>
                <option value="on_leave">On Leave</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Demo Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@Anasamng.demo"
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 font-medium text-slate-700 bg-slate-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl cursor-pointer"
            >
              Save Profile
            </button>
          </div>
        </form> */}
        
<form
  onSubmit={async (e) => {
    e.preventDefault();

    if (!name.trim()) return;

    const roleMeta =
      ROLE_OPTIONS.find((r) => r.role === role) ?? ROLE_OPTIONS[0];

        const emailValue =
      email.trim() ||
      `${name.trim().toLowerCase().replace(/\s+/g, ".")}@Anasamng.demo`;

      const existingBackendStaff = backendStaff.find((s)=> s.id === editingId)

    // Editing an staff stored in django
    if (editingId && existingBackendStaff) {
      try {
        const updatedRecord = await updateStaffMember(editingId, {
        name: name.trim(),
        role,
        role_label: roleMeta.label,
        phone: phone.trim(),
        email: emailValue,
        department: roleMeta.department,
        status,
        joined_date: existingBackendStaff.joinedDate,
        avatar_url: existingBackendStaff.avatarUrl || "",
      });
      
      const convertedStaff = convertApiStaffToFrontend(updatedRecord);

      setBackendStaff((previousStaff)=>
        previousStaff.map((member)=> 
          member.id === editingId ? convertedStaff : member))


      setModalOpen(false);
      alert("staff member updated successfully")
} catch(error) {
  console.error("error updating staff: ", error);
  alert(
        error instanceof Error
          ? error.message
          : "Could not update staff member."
      );
}
      return;
    }
      // CASE 3: An editing ID exists, but the record wasn't found.
  // Do not accidentally create a new user.
  if (editingId) {
    alert("Could not find this staff member. Please refresh the page.");
    return;
  }


    // Creating a new staff member in Django.
    try {
      const newStaff = await createStaffMember({
        name: name.trim(),
        role,
        role_label: roleMeta.label,
        phone: phone.trim(),
        email: emailValue,
        department: roleMeta.department,
        status,
        joined_date: "2026-10-30",
        avatar_url: "",
      }, { username: loginUsername.trim(), password: initialPassword });

      // Convert Django's response into React's staff format.
      const convertedStaff = convertApiStaffToFrontend(newStaff);

      // Add the new staff member to the page immediately.
      setBackendStaff((previousStaff) => [
        ...previousStaff,
        convertedStaff,
      ]);

      setModalOpen(false);

      alert("Staff member saved successfully!");
    } catch (error) {
      console.error("Error saving staff member:", error);

      alert(
        error instanceof Error
          ? error.message
          : "Could not save staff member. Please try again."
      );
    }
  }}
  className="space-y-3 text-xs"
>
  <div>
    <label className="block font-medium text-slate-700 mb-1">
      Full Name
    </label>
    <input
      type="text"
      value={name}
      onChange={(e) => setName(e.target.value)}
      placeholder="e.g. Folake Adenuga"
      className="w-full px-3 py-2 rounded-xl border border-slate-200"
      required
    />
  </div>

  <div>
    <label className="block font-medium text-slate-700 mb-1">
      Role
    </label>
    <select
      value={role}
      onChange={(e) => setRole(e.target.value as UserRole)}
      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
    >
      {ROLE_OPTIONS.map((r) => (
        <option key={r.role} value={r.role}>
          {r.label} ({r.department})
        </option>
      ))}
    </select>
  </div>

  <div className="grid grid-cols-2 gap-3">
    <div>
      <label className="block font-medium text-slate-700 mb-1">
        Phone Number
      </label>
      <input
        type="text"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        className="w-full px-3 py-2 font-mono rounded-xl border border-slate-200"
        required
      />
    </div>

    <div>
      <label className="block font-medium text-slate-700 mb-1">
        Status
      </label>
      <select
        value={status}
        onChange={(e) =>
          setStatus(e.target.value as "active" | "on_leave")
        }
        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
      >
        <option value="active">Active</option>
        <option value="on_leave">On Leave</option>
      </select>
    </div>
  </div>

  <div>
    <label className="block font-medium text-slate-700 mb-1">
      Demo Email
    </label>
    <input
      type="email"
      value={email}
      onChange={(e) => setEmail(e.target.value)}
      placeholder="staff@Anasamng.demo"
      className="w-full px-3 py-2 rounded-xl border border-slate-200"
    />
  </div>

  {!editingId && <div className="grid grid-cols-2 gap-3">
    <div>
      <label className="block font-medium text-slate-700 mb-1">Login Username</label>
      <input type="text" autoComplete="off" value={loginUsername} onChange={(e) => setLoginUsername(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200" required />
    </div>
    <div>
      <label className="block font-medium text-slate-700 mb-1">Initial Password</label>
      <input type="password" autoComplete="new-password" minLength={12} value={initialPassword} onChange={(e) => setInitialPassword(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200" required />
    </div>
    <p className="col-span-2 text-[11px] text-slate-500">Set a unique username and a password of at least 12 characters. Share the credentials securely with the staff member.</p>
  </div>}

  <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
    <button
      type="button"
      onClick={() => setModalOpen(false)}
      className="px-4 py-2 font-medium text-slate-700 bg-slate-100 rounded-xl cursor-pointer"
    >
      Cancel
    </button>

    <button
      type="submit"
      className="px-4 py-2 font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl cursor-pointer"
    >
      Save Profile
    </button>
  </div>
</form>

      </Modal>
    </div>
  );
};
