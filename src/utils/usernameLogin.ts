export const findUsernameEmailMatches = (emails: string[], username: string): string[] => {
  const normalizedUsername = username.trim().toLowerCase();
  if (!normalizedUsername || normalizedUsername.includes('@')) {
    return [];
  }

  return emails.filter((email) => {
    const separator = email.lastIndexOf('@');
    return separator > 0 && email.slice(0, separator).toLowerCase() === normalizedUsername;
  });
};

export const getUsernameEmailCandidates = (username: string, knownEmails: string[] | null): string[] => {
  const normalizedUsername = username.trim().toLowerCase();
  if (!normalizedUsername) {
    return [];
  }
  if (normalizedUsername.includes('@')) {
    return [normalizedUsername];
  }

  const matches = knownEmails ? findUsernameEmailMatches(knownEmails, normalizedUsername) : [];
  if (matches.length > 1) {
    return [];
  }
  if (matches.length === 1) {
    return matches;
  }

  return [
    normalizedUsername,
    `${normalizedUsername}@villagio.com`,
    `${normalizedUsername}@villagiodilux.com.br`,
    `${normalizedUsername}@villagio.local`,
  ];
};
