import "server-only";
import { db } from "@/lib/db";

/** Admin AI assistant switch (Admin → Settings). Off unless switched on. */
export const getAiOn = async () => (await db.cmd<string | null>(["GET", "adminai:on"]).catch(() => null)) === "1";
export const setAiOn = (on: boolean) => db.cmd(["SET", "adminai:on", on ? "1" : "0"]);
