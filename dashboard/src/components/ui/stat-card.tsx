import { ArrowUp, ArrowDown, Minus } from "lucide-react";

interface StatCardProps {
  label: string;
  value: string | number;
  trend?: "up" | "down" | "flat";
  trendValue?: string;
  color?: "blue" | "green" | "red" | "yellow" | "gray";
  icon?: React.ReactNode;
}

const colorMap = {
  blue: "border-l-blue-500",
  green: "border-l-green-500",
  red: "border-l-red-500",
  yellow: "border-l-yellow-500",
  gray: "border-l-gray-400",
};

const trendColorMap = {
  up: "text-green-600",
  down: "text-red-600",
  flat: "text-gray-500",
};

export function StatCard({ label, value, trend, trendValue, color = "blue", icon }: StatCardProps) {
  return (
    <div className={`rounded-lg border border-l-4 ${colorMap[color]} bg-white p-4 shadow-sm`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-gray-500">{label}</p>
          <p className="mt-1 text-2xl font-bold">{value}</p>
          {trend && trendValue && (
            <div className={`mt-1 flex items-center gap-1 text-xs ${trendColorMap[trend]}`}>
              {trend === "up" && <ArrowUp className="h-3 w-3" />}
              {trend === "down" && <ArrowDown className="h-3 w-3" />}
              {trend === "flat" && <Minus className="h-3 w-3" />}
              <span>{trendValue}</span>
            </div>
          )}
        </div>
        {icon && <div className="text-gray-400">{icon}</div>}
      </div>
    </div>
  );
}
