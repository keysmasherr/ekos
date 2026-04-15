import { ShieldX } from "lucide-react";

export default function AccessDenied() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center">
      <ShieldX className="mb-4 h-16 w-16 text-red-400" />
      <h1 className="mb-2 text-2xl font-bold">Access Denied</h1>
      <p className="mb-6 text-gray-500">
        The EKOS dashboard is only available to managers and founders.
      </p>
      <p className="text-sm text-gray-400">
        Caretakers and field staff use WhatsApp for all interactions.
      </p>
    </div>
  );
}
