import Command from "./command.ts";
import ConfigPanel from "./configPanel.ts";

export default [Command, ...ConfigPanel] as const;
