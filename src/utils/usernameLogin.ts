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
