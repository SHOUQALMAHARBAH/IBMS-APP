import { hasPermission } from './permissions';

/**
 * Whether a customer's own file opens for him. The list of customers opens with a narrower code, so a screen that only
 * links to a file asks here: the code is the file's, and not a grant of the screen that carries the link.
 */
export const opensCustomerFile = (
  user: Parameters<typeof hasPermission>[0],
): boolean => hasPermission(user, 'customer.360-view.read');
