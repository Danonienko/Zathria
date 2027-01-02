import { StatusCodes } from "http-status-codes";

import { defenderSchema, type DefenderData } from "./schema.ts";

interface GetDefenderDataProps {
	readonly openCloudKey: string;
	readonly universeId: string;
	readonly dataStoreName: string;
}

const BASE_URL = "https://apis.roblox.com";

export async function getDefenderData(
	userId: string,
	{ openCloudKey, universeId, dataStoreName }: GetDefenderDataProps
): Promise<DefenderData | null> {
	const dataStoreUrl = `${BASE_URL}/cloud/v2/universes/${universeId}/data-stores/${encodeURIComponent(dataStoreName)}/entries/${userId}-MAIN`;

	const response = await fetch(dataStoreUrl, {
		headers: { "x-api-key": openCloudKey },
		signal: AbortSignal.timeout(10_000),
	});

	if (response.status === StatusCodes.NOT_FOUND) return null;
	if (!response.ok)
		throw new Error(`Roblox data store request failed with status ${response.status}`, {
			cause: await response.text(),
		});

	const body = await response.json();

	const defender = defenderSchema.parse(body);
	if (defender.state === "DELETED") return null;

	return defender.value;
}
