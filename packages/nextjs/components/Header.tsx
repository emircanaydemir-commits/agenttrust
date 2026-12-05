"use client";

import React, { useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { hardhat } from "viem/chains";
import { Bars3Icon, ClockIcon, CpuChipIcon, HandRaisedIcon } from "@heroicons/react/24/outline";
import { FaucetButton, RainbowKitCustomConnectButton } from "~~/components/scaffold-eth";
import { useOutsideClick, useTargetNetwork } from "~~/hooks/scaffold-eth";

type HeaderMenuLink = {
  label: string;
  href: string;
  icon?: React.ReactNode;
};

// AgentTrust has two modes: manual (the user signs each trade) and autonomous (an agent trades
// within an on-chain policy), plus History (the wallet's TradeVault trades read from Sepolia).
// The Scaffold-ETH debug page stays reachable at /debug but is not in the menu.
export const menuLinks: HeaderMenuLink[] = [
  {
    label: "Manual",
    href: "/",
    icon: <HandRaisedIcon className="h-4 w-4" />,
  },
  {
    label: "Autonomous",
    href: "/autonomous",
    icon: <CpuChipIcon className="h-4 w-4" />,
  },
  {
    label: "History",
    href: "/history",
    icon: <ClockIcon className="h-4 w-4" />,
  },
];

export const HeaderMenuLinks = () => {
  const pathname = usePathname();

  return (
    <>
      {menuLinks.map(({ label, href, icon }) => {
        const isActive = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <li key={href} className="h-full">
            <Link
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={`${
                isActive ? "bg-base-300 font-semibold" : ""
              } hover:bg-base-300 focus:!bg-base-300 h-full px-4 text-sm gap-2 flex items-center whitespace-nowrap`}
            >
              {icon}
              <span>{label}</span>
            </Link>
          </li>
        );
      })}
    </>
  );
};

/**
 * Site header
 */
export const Header = () => {
  const { targetNetwork } = useTargetNetwork();
  const isLocalNetwork = targetNetwork.id === hardhat.id;

  const burgerMenuRef = useRef<HTMLDetailsElement>(null);
  useOutsideClick(burgerMenuRef, () => {
    burgerMenuRef.current?.removeAttribute("open");
  });

  return (
    <div className="sticky lg:static top-0 navbar bg-base-100 min-h-16 shrink-0 justify-between z-20 border-b-2 border-base-300 p-0 sm:px-2">
      <div className="navbar-start w-auto self-stretch">
        <details className="dropdown" ref={burgerMenuRef}>
          <summary className="ml-1 btn btn-ghost lg:hidden hover:bg-transparent">
            <Bars3Icon className="h-1/2" />
          </summary>
          <ul
            className="menu menu-compact dropdown-content mt-3 p-2 shadow-lg bg-base-100 w-52 [--menu-active-fg:var(--color-base-content)] [--menu-active-bg:var(--color-base-300)]"
            onClick={() => {
              burgerMenuRef.current?.removeAttribute("open");
            }}
          >
            <HeaderMenuLinks />
          </ul>
        </details>
        <Link href="/" className="flex items-center gap-2 ml-1 mr-2 lg:ml-4 lg:mr-6 shrink-0">
          <div className="flex relative w-8 h-8 sm:w-10 sm:h-10">
            <Image alt="" className="cursor-pointer" fill src="/agenttrust.svg" />
          </div>
          <div className="flex flex-col">
            <span className="font-bold leading-tight">AgentTrust</span>
            <span className="hidden sm:block text-xs">Trade with guardrails</span>
          </div>
        </Link>
        <ul className="hidden lg:flex lg:flex-nowrap h-full m-0 p-0 list-none">
          <HeaderMenuLinks />
        </ul>
      </div>
      <div className="navbar-end grow mr-4">
        <RainbowKitCustomConnectButton />
        {isLocalNetwork && <FaucetButton />}
      </div>
    </div>
  );
};
