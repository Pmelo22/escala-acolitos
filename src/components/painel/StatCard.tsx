interface StatCardProps {
  label: string;
  value: number;
  icon: string;
  borderColor: string;
  iconBg: string;
  iconColor: string;
}

export function StatCard({ label, value, icon, borderColor, iconBg, iconColor }: StatCardProps) {
  return (
    <div
      className="bg-white rounded-2xl p-6 shadow-sm flex items-center gap-5"
      style={{ borderLeft: `4px solid ${borderColor}` }}
    >
      <div
        className="w-14 h-14 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ backgroundColor: iconBg }}
      >
        <span
          className="material-symbols-outlined text-[28px]"
          style={{ color: iconColor }}
        >
          {icon}
        </span>
      </div>
      <div>
        <p className="text-sm text-slate-500 font-medium">{label}</p>
        <p className="text-3xl font-black text-slate-900 leading-none mt-0.5">{value}</p>
      </div>
    </div>
  );
}
