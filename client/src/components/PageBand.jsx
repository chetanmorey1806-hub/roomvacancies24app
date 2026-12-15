// The dark heading strip used by the search pages.
export default function PageBand({ title, lead, action, children }) {
  return (
    <section className="band"><div className="wrap relative py-8 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-white">{title}</h1>{lead && <p className="mt-1.5 text-[#d3e2f9]">{lead}</p>}</div>{action}</div>{children}
    </div></section>
  );
}
