import { SwitchTheme } from "~~/components/SwitchTheme";

/**
 * Site footer (B3: no Scaffold-ETH template price badge or floating overlap).
 */
export const Footer = () => {
  return (
    <footer className="mt-8 border-t border-base-300 bg-base-100/70 px-4 py-5">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 text-sm text-base-content/70">
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="https://github.com/emircanaydemir-commits/agenttrust"
            target="_blank"
            rel="noreferrer"
            className="link text-base-content"
          >
            GitHub
          </a>
          <span aria-hidden="true">·</span>
          <span>Built on Scaffold-ETH 2</span>
        </div>
        <SwitchTheme className="" />
      </div>
    </footer>
  );
};
