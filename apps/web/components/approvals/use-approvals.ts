'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  getApprovals,
  type ApprovalList,
} from '../../lib/approvals/approvals-api';
import { useAuth } from '../../lib/auth/auth-context';

/*
 * ط١٢١ — the cards of one screen ask together: one question for the whole list, and not one for each card. What was
 * answered is asked again after an act.
 */
const ASK_AGAIN_AFTER_MS = 5_000;
let asked: { by: string; at: number; answer: Promise<ApprovalList> } | null =
  null;
const readers = new Set<() => void>();

function ask(by: string): Promise<ApprovalList> {
  if (
    asked === null ||
    asked.by !== by ||
    Date.now() - asked.at > ASK_AGAIN_AFTER_MS
  ) {
    asked = { by, at: Date.now(), answer: getApprovals() };
  }
  return asked.answer;
}

/** After an act: every card of the screen reads where its request stands now. */
export function approvalsChanged() {
  asked = null;
  for (const read of readers) read();
}

/** The waiting requests, in an office that put a chain on some kind. Null elsewhere, and until it is answered. */
export function useApprovals(): ApprovalList | null {
  const { user } = useAuth();
  const by = user?.hasApprovalChains === true ? user.id : null;
  const [list, setList] = useState<{ by: string; of: ApprovalList } | null>(
    null,
  );
  const read = useCallback(() => {
    if (by === null) return;
    // Where it was not answered the card says nothing of stages: the api still refuses whoever comes before his turn.
    ask(by).then(
      (of) => setList({ by, of }),
      () => undefined,
    );
  }, [by]);
  useEffect(() => {
    readers.add(read);
    read();
    return () => {
      readers.delete(read);
    };
  }, [read]);
  return list !== null && list.by === by ? list.of : null;
}
