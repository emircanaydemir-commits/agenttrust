"use client";

import { useEffect, useReducer } from "react";
import { nowUnixSeconds } from "~~/lib/time";
import { initialTradeFlowState, tradeFlowReducer } from "~~/lib/trade-flow/reducer";

export function useTradeFlow() {
  const [state, dispatch] = useReducer(tradeFlowReducer, initialTradeFlowState);

  useEffect(() => {
    const timer = setInterval(() => dispatch({ type: "TICK", now: nowUnixSeconds() }), 1_000);
    return () => clearInterval(timer);
  }, []);

  return { state, dispatch };
}
