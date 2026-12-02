/**
 * Squadron configuration. This is the ONLY place the destination inbox is
 * defined — it is deliberately not read from the URL, so a crafted link
 * cannot redirect completed forms to someone else's address.
 */
export const CONFIG = {
  squadronName: '440 (1st Manx) Sqn',
  unit: '440 (1st Manx) Sqn',
  wing: 'Merseyside',
  inbox: '440@rafac.mod.gov.uk',
} as const;
