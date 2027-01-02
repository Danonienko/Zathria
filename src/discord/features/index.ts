import Configure from "./configure/index.ts";
import defender from "./defender/index.ts";
import Ping from "./ping.ts";

export default [Ping, ...Configure, ...defender] as const;
