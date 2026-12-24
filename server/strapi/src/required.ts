/** A setting that Strapi cannot start without. `yarn setup` in server/ writes all of them. */
export function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is missing. Run \`yarn setup\` in server/, which writes strapi/.env.`);
  }
  return value;
}
