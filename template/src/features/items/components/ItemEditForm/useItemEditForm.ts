import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { useUpdateItemMutation } from '@features/items/api/mutations';
import {
  EditItemSchema,
  type EditItem,
  type EditItemInput,
  type Item,
} from '@features/items/types';

/** Logic of the edit form: the values of the item, and sending only what changed. */
export function useItemEditForm(item: Item, onDone: () => void) {
  const updateItem = useUpdateItemMutation();
  const { control, handleSubmit } = useForm<EditItemInput, unknown, EditItem>({
    resolver: zodResolver(EditItemSchema),
    defaultValues: {
      title: item.title,
      price: String(item.price),
      description: item.description,
      category: item.category,
      stock: item.stock,
    },
  });

  const submit = handleSubmit((values) => {
    // Somebody else may have changed another field meanwhile. That change must stay.
    const changes = Object.fromEntries(
      EditItemSchema.keyof()
        .options.filter((key) => values[key] !== item[key])
        .map((key) => [key, values[key]]),
    ) as Partial<EditItem>;
    if (Object.keys(changes).length === 0) {
      onDone();
      return;
    }
    updateItem.mutate({ id: item.id, changes }, { onSuccess: onDone });
  });

  return {
    control,
    isPending: updateItem.isPending,
    onSubmit: () => {
      void submit();
    },
  };
}
