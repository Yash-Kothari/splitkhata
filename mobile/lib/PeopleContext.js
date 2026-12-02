import { createContext, useContext, useMemo } from 'react';
import { provisionalName, memberLabels } from './utils';

// The shared edition identifies a person by their lowercase Gmail everywhere (entries, splits, balances), so a name is
// only ever looked up to be shown: change it and nothing saved has to change. Two people may share a name; they are
// then shown with the start of their Gmail (memberLabels). In the admin app the people are already
// names, and without a provider `label` hands back what it is given.
const PeopleContext = createContext({ label: (key) => key });

// memberDocs: the open group's person records ({ name, email }).
export function PeopleProvider({ memberDocs, children }) {
  const value = useMemo(() => {
    const names = memberLabels(memberDocs);
    return {
      label: (key) => names.get(key) ?? (String(key).includes('@') ? provisionalName(key) : key),
    };
  }, [memberDocs]);
  return <PeopleContext.Provider value={value}>{children}</PeopleContext.Provider>;
}

export function usePeople() {
  return useContext(PeopleContext);
}

// Pick-list options for a set of people: the key is what is saved, the name is what is shown.
export function personOptions(keys, label) {
  return keys.map((key) => ({ value: key, label: label(key) }));
}
