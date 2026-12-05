"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { hardhat } from "viem/chains";
import { FaucetButton, RainbowKitCustomConnectButton } from "~~/components/scaffold-eth";
import { useTargetNetwork } from "~~/hooks/scaffold-eth";

export const menuLinks = [
  { label: "Manual", href: "/" },
  { label: "Autonomous", href: "/autonomous" },
  { label: "History", href: "/history" },
];

export const HeaderMenuLinks = () => {
  const pathname = usePathname();

  return menuLinks.map(({ label, href }) => {
    const isActive = href === "/" ? pathname === "/" : pathname.startsWith(href);
    return (
      <li key={href}>
        <Link
          href={href}
          aria-current={isActive ? "page" : undefined}
          className={`block rounded-full px-3 py-2 text-sm sm:px-5 ${isActive ? "bg-secondary font-semibold text-secondary-content" : "hover:bg-base-200"}`}
        >
          {label}
        </Link>
      </li>
    );
  });
};

export const Header = () => {
  const { targetNetwork } = useTargetNetwork();
  const isLocalNetwork = targetNetwork.id === hardhat.id;

  return (
    <header className="border-b border-base-300 bg-base-100">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2">
          <Image alt="" width={38} height={38} src="/agenttrust.svg" />
          <span className="text-lg font-bold tracking-tight sm:text-xl">AgentTrust</span>
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge border-0 bg-secondary text-secondary-content">
            {isLocalNetwork ? "Local network" : "Sepolia Testnet"}
          </span>
          <RainbowKitCustomConnectButton />
          {isLocalNetwork && <FaucetButton />}
        </div>
      </div>
      <nav aria-label="AgentTrust navigation" className="border-t border-base-300">
        <ul className="mx-auto my-0 flex max-w-7xl list-none gap-1 px-4 py-2 sm:gap-2 sm:px-6">
          <HeaderMenuLinks />
        </ul>
      </nav>
    </header>
  );
};
