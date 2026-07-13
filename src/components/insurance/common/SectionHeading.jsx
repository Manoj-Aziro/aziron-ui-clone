export default function SectionHeading({ icon: Icon, label }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <Icon size={13} className="text-[#64748b]" />
      <h2 className="text-xs font-semibold uppercase tracking-wider text-[#64748b]">{label}</h2>
    </div>
  );
}
