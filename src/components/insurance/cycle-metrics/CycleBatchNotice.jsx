import { FlowTileIcon } from '@/components/icons/flow-tile-icon';

export default function CycleBatchNotice({ title, message }) {
  return (
    <section className="rounded-2xl border border-[#e8d58b] bg-[#fff7df] p-4 text-[#b35b00] shadow-sm">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-[#ffeab5] p-2 text-[#d68d00]">
          <FlowTileIcon className="h-4 w-4" />
        </div>

        <div>
          <h4 className="text-[18px] font-bold leading-none tracking-tight">{title}</h4>
          <p className="text-[14px] mt-1 leading-[1.35] text-[#cc6a0c]">{message}</p>
        </div>
      </div>
    </section>
  );
}
