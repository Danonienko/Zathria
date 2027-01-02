import Configure from "./Configure/index.ts";
import defender from "./defender/index.ts";
import Ping from "./Ping.ts";

export default [Ping, ...Configure, ...defender] as const;
