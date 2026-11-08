
import Loading from "@/components/loading";

export default function LoadingPage() {
  return (
    <div className="
      relative flex min-h-[70vh] w-full
      items-center justify-center
      overflow-hidden
      bg-slate-50
      px-4 py-10
      transition-colors duration-300
      dark:bg-[#080f1e]
    ">
      {/* Background Decoration */}
      <div className="
        pointer-events-none absolute inset-0
        overflow-hidden
      ">
        <div className="
          absolute -left-24 -top-24
          h-72 w-72 rounded-full
          bg-blue-400/10 blur-[100px]
          dark:bg-blue-500/10
        " />

        <div className="
          absolute -bottom-24 -right-24
          h-72 w-72 rounded-full
          bg-emerald-400/10 blur-[100px]
          dark:bg-emerald-500/10
        " />
      </div>

      {/* Loading Content */}
      <div className="
        relative z-10 w-full max-w-md
        rounded-3xl
        border border-slate-200/80
        bg-white/85
        px-6 py-10
        shadow-xl shadow-slate-200/40
        backdrop-blur-xl
        transition-all duration-300
        dark:border-slate-700/60
        dark:bg-[#111c30]/85
        dark:shadow-black/20
        sm:px-10 sm:py-12
      ">
        {/* Brand Indicator */}
        <div className="mb-7 flex flex-col items-center">
          <div className="
            flex h-14 w-14 items-center justify-center
            rounded-2xl
            border border-blue-100
            bg-gradient-to-br from-blue-50 to-emerald-50
            shadow-sm shadow-blue-500/10
            dark:border-slate-600/60
            dark:from-blue-500/15
            dark:to-emerald-500/15
          ">
            <div className="
              h-6 w-6 rounded-full
              border-[3px] border-blue-200
              border-t-blue-600
              animate-spin
              dark:border-slate-600
              dark:border-t-emerald-400
            " />
          </div>

          <h2 className="
            mt-5 text-lg font-bold tracking-tight
            text-slate-800
            dark:text-white
          ">
            MGB ERP
          </h2>

          <p className="
            mt-1 text-xs font-medium tracking-[0.18em]
            text-slate-400 uppercase
            dark:text-slate-500
          ">
            Enterprise Management System
          </p>
        </div>

        {/* Main Loading Component */}
        <div className="
          w-full
          [&_*]:transition-colors
          [&_*]:duration-300
        ">
          <Loading text="Memuat halaman..." />
        </div>

        {/* Footer */}
        <div className="
          mt-8 flex items-center justify-center gap-2
          border-t border-slate-100 pt-5
          dark:border-slate-700/60
        ">
          <span className="
            h-1.5 w-1.5 rounded-full
            bg-emerald-500
            animate-pulse
          " />

          <p className="
            text-[11px] font-medium
            text-slate-400
            dark:text-slate-500
          ">
            Mohon tunggu, sedang menyiapkan data
          </p>
        </div>
      </div>
    </div>
  );
}
