const page = globalThis as unknown as { location: { reload: () => void } };
const restart = () => {
  page.location.reload();
};

export default { restart, Restart: restart, getReason: () => Promise.resolve(null) };
