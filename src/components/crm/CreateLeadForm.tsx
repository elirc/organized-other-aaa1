"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { useCreateLead } from "@/hooks/useLeads";

export function CreateLeadForm() {
  const createLead = useCreateLead();
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    companyName: "",
    estimatedValue: "0"
  });

  return (
    <form
      className="grid gap-3 border-b border-line bg-white px-5 py-4 md:grid-cols-[1fr_1fr_1.4fr_1.4fr_130px_44px]"
      onSubmit={(event) => {
        event.preventDefault();
        createLead.mutate({
          firstName: form.firstName,
          lastName: form.lastName,
          email: form.email || undefined,
          companyName: form.companyName || undefined,
          estimatedValue: Number(form.estimatedValue || 0)
        });
      }}
    >
      {[
        ["firstName", "First"],
        ["lastName", "Last"],
        ["email", "Email"],
        ["companyName", "Company"],
        ["estimatedValue", "Value"]
      ].map(([field, label]) => (
        <label key={field} className="grid gap-1 text-xs font-semibold uppercase tracking-normal text-moss">
          {label}
          <input
            className="h-10 rounded-md border border-line bg-cloud px-3 text-sm font-normal normal-case text-ink outline-none focus:border-jade"
            value={form[field as keyof typeof form]}
            type={field === "estimatedValue" ? "number" : "text"}
            onChange={(event) => setForm((current) => ({ ...current, [field]: event.target.value }))}
          />
        </label>
      ))}
      <button
        className="flex h-10 w-10 items-center justify-center self-end rounded-md bg-jade text-white disabled:opacity-50"
        type="submit"
        title="Create lead"
        disabled={createLead.isPending || !form.firstName || !form.lastName}
      >
        <Plus size={18} />
      </button>
    </form>
  );
}
