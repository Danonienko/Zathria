import { makeSlashCommand, makeStringOption } from "discord-hono";
import factory from "../init";

const Echo = factory.command(
	makeSlashCommand("echo", "Echoes back the text provided").options([
		makeStringOption("text", "The text to echo back").required(true),
	]),

	(c) => {
		return c.res(c.var.text);
	},
);

export default Echo;
