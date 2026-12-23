import { LayoutDashboard, MessagesSquare, MessageCircle, Video, Settings2, Factory, Store, Wallet, ShoppingCart } from "lucide-react";

const icons = { dashboard: LayoutDashboard, discuss: MessagesSquare, pesan: MessageCircle, meeting: Video, settings: Settings2, manufacture: Factory, outlet: Store, finance: Wallet, pos: ShoppingCart };
export type LauncherKind = keyof typeof icons;
const colors: Record<LauncherKind, string> = {
  dashboard: "#74536F", discuss: "#E45D55", pesan: "#18A6A0", meeting: "#4389D6",
  settings: "#77859A", manufacture: "#E99037", outlet: "#875DB5", finance: "#823F77", pos: "#D75C89",
};
export default function LauncherIcon({ kind }: { kind: LauncherKind }) {
  const Icon = icons[kind];
  return <span className="relative flex h-[68px] w-[68px] items-center justify-center overflow-hidden rounded-[17px] shadow-[0_5px_12px_rgba(0,0,0,.12)] transition-transform duration-200 group-hover:-translate-y-1 group-hover:scale-105" style={{background: colors[kind]}}>
    <span className="absolute -right-4 -top-5 h-14 w-14 rotate-45 rounded-xl bg-white/20" />
    <span className="absolute -bottom-7 -left-3 h-14 w-14 rotate-45 rounded-xl bg-black/10" />
    <Icon className="relative h-9 w-9 text-white" strokeWidth={1.8} />
  </span>;
}
