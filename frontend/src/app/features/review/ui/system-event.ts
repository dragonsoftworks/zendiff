/** Azure DevOps writes a vote event as "<name> voted <number>". This shows the vote as a word. */
const VOTE_EVENT = /^(.+) voted (-?\d+)$/;

function voteWord(vote: number): string | undefined {
  switch (vote) {
    case 10:
      return $localize`:@@review.vote.approved:approved`;
    case 5:
      return $localize`:@@review.vote.approvedWithSuggestions:approved with suggestions`;
    case -5:
      return $localize`:@@review.vote.waitingForAuthor:waiting for author`;
    case -10:
      return $localize`:@@review.vote.rejected:rejected`;
    case 0:
      return $localize`:@@review.vote.reset:reset vote`;
    default:
      return undefined;
  }
}

/** Text shown for a system event. Vote events show the vote's word; other events keep Azure's text. */
export function systemEventText(body: string): string {
  const match = VOTE_EVENT.exec(body.trim());
  if (!match) {
    return body;
  }
  const word = voteWord(Number(match[2]));
  if (word === undefined) {
    return body;
  }
  const name = match[1] ?? "";
  return $localize`:@@review.event.voted:${name}:name: voted: ${word}:word:`;
}
