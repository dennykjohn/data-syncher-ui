import { useMemo, useState } from "react";

import {
  Box,
  Button,
  CloseButton,
  Dialog,
  Flex,
  Portal,
  Text,
} from "@chakra-ui/react";

import { GoPlus } from "react-icons/go";

import { AxiosError } from "axios";

import { toaster } from "@/components/ui/toaster";
import {
  MAX_TABLES_PER_BATCH,
  batchCapacityRemaining,
  canAssignTablesToBatch,
} from "@/constants/batches";
import { useAddTablesToBatch } from "@/queryOptions/connector/schema/useBatches";
import {
  type AssignTablesErrorResponse,
  type MigrationBatch,
} from "@/types/connectors";

import NewBatchModal from "./NewBatchModal";
import { frequencyLabel } from "./scheduleOptions";

interface BatchPickerModalProps {
  open: boolean;
  onClose: () => void;
  connectionId: number;
  tables: string[];
  batches: MigrationBatch[];
  onRequestOrganize?: (_tableNames: string[]) => void;
}

const BatchPickerModal = ({
  open,
  onClose,
  connectionId,
  tables,
  batches,
  onRequestOrganize,
}: BatchPickerModalProps) => {
  const [selectedBatchId, setSelectedBatchId] = useState<number | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const { mutate: addTables, isPending } = useAddTablesToBatch(connectionId);

  const exceedsBatchCap = tables.length > MAX_TABLES_PER_BATCH;

  const selectedBatch = useMemo(
    () => batches.find((b) => b.id === selectedBatchId) ?? null,
    [batches, selectedBatchId],
  );

  const canAssignSelected = useMemo(() => {
    if (!selectedBatch || tables.length === 0 || exceedsBatchCap) return false;
    return canAssignTablesToBatch(selectedBatch, tables.length);
  }, [selectedBatch, tables.length, exceedsBatchCap]);

  const handleAssign = () => {
    if (!selectedBatchId || tables.length === 0) return;
    if (exceedsBatchCap) {
      onRequestOrganize?.(tables);
      return;
    }
    if (!canAssignSelected) return;

    addTables(
      { batchId: selectedBatchId, payload: { tables } },
      {
        onSuccess: () => {
          toaster.success({
            title:
              tables.length === 1
                ? `Moved ${tables[0]}`
                : `Moved ${tables.length} tables`,
          });
          onClose();
        },
        onError: (err: unknown) => {
          const axiosErr = err as AxiosError<AssignTablesErrorResponse>;
          const data = axiosErr?.response?.data;
          const conflicts = data?.conflicts;
          if (axiosErr?.response?.status === 409 && conflicts?.length) {
            toaster.error({
              title: "Some tables already belong to a batch",
              description: conflicts
                .map((c) => `${c.table_name} → ${c.batch_name}`)
                .join(", "),
            });
            return;
          }
          if (axiosErr?.response?.status === 400 && data?.max_per_batch) {
            toaster.error({
              title: "Batch is full",
              description:
                data.error ?? `Maximum ${data.max_per_batch} tables per batch.`,
            });
            return;
          }
          toaster.error({ title: "Could not move tables" });
        },
      },
    );
  };

  if (exceedsBatchCap && open && !isCreateOpen) {
    return (
      <Dialog.Root lazyMount open={open} size="md">
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content>
              <Dialog.Header>
                <Dialog.Title>Too many tables for one batch</Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                <Text fontSize="sm" color="gray.700">
                  {tables.length} tables selected. Each batch holds at most{" "}
                  {MAX_TABLES_PER_BATCH}. Use organize into batches to split
                  them automatically.
                </Text>
              </Dialog.Body>
              <Dialog.Footer>
                <Button variant="outline" onClick={onClose}>
                  Cancel
                </Button>
                <Button
                  colorPalette="brand"
                  onClick={() => {
                    onRequestOrganize?.(tables);
                    onClose();
                  }}
                >
                  Organize into batches
                </Button>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    );
  }

  return (
    <>
      <Dialog.Root
        lazyMount
        open={open && !isCreateOpen}
        size="md"
        onOpenChange={(e) => {
          if (e.open) setSelectedBatchId(batches[0]?.id ?? null);
        }}
      >
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content>
              <Dialog.Header>
                <Dialog.Title>
                  {tables.length === 1
                    ? `Move "${tables[0]}" to batch`
                    : `Move ${tables.length} tables to batch`}
                </Dialog.Title>
              </Dialog.Header>
              <Dialog.Body>
                <Flex direction="column" gap={2}>
                  {batches.length === 0 && (
                    <Text color="gray.600" fontSize="sm">
                      No batches yet. Create one to get started.
                    </Text>
                  )}

                  {batches.map((batch) => {
                    const isSelected = selectedBatchId === batch.id;
                    const remaining = batchCapacityRemaining(batch);
                    const fits = canAssignTablesToBatch(batch, tables.length);
                    return (
                      <Box
                        key={batch.id}
                        as="button"
                        onClick={() => setSelectedBatchId(batch.id)}
                        textAlign="left"
                        px={3}
                        py={2}
                        borderRadius="md"
                        borderWidth={1}
                        borderColor={isSelected ? "brand.500" : "gray.300"}
                        bgColor={isSelected ? "brand.50" : "white"}
                        opacity={fits ? 1 : 0.65}
                        _hover={{ borderColor: "brand.500" }}
                        cursor="pointer"
                      >
                        <Flex
                          justifyContent="space-between"
                          alignItems="center"
                          gap={3}
                        >
                          <Flex direction="column" gap={0.5}>
                            <Text fontSize="sm" fontWeight="semibold">
                              {batch.name}
                            </Text>
                            <Text fontSize="xs" color="gray.600">
                              {frequencyLabel(batch.time_frequency)} ·{" "}
                              {batch.execution_order} · {batch.table_count ?? 0}{" "}
                              / {MAX_TABLES_PER_BATCH} tables
                            </Text>
                            {!fits && tables.length > 0 && (
                              <Text fontSize="xs" color="orange.700">
                                Need {tables.length} slots, {remaining} left —
                                use Organize into batches
                              </Text>
                            )}
                          </Flex>
                          {batch.status === "paused" && (
                            <Text
                              fontSize="xs"
                              color="orange.600"
                              fontWeight="semibold"
                            >
                              Paused
                            </Text>
                          )}
                        </Flex>
                      </Box>
                    );
                  })}

                  <Button
                    variant="outline"
                    size="sm"
                    mt={2}
                    onClick={() => {
                      if (tables.length > MAX_TABLES_PER_BATCH) {
                        onRequestOrganize?.(tables);
                        onClose();
                        return;
                      }
                      setIsCreateOpen(true);
                    }}
                  >
                    <GoPlus />
                    Create New Batch
                  </Button>
                </Flex>
              </Dialog.Body>
              <Dialog.Footer>
                <Dialog.ActionTrigger asChild>
                  <Button variant="outline" onClick={onClose}>
                    Cancel
                  </Button>
                </Dialog.ActionTrigger>
                <Button
                  colorPalette="brand"
                  loading={isPending}
                  disabled={!canAssignSelected}
                  onClick={handleAssign}
                >
                  Move here
                </Button>
              </Dialog.Footer>
              <Dialog.CloseTrigger asChild>
                <CloseButton size="sm" onClick={onClose} />
              </Dialog.CloseTrigger>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>

      <NewBatchModal
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        connectionId={connectionId}
        defaultName={`Batch ${batches.length + 1}`}
        tablesToAssign={tables}
        onRequestOrganize={onRequestOrganize}
        onCreated={() => {
          setIsCreateOpen(false);
          onClose();
        }}
      />
    </>
  );
};

export default BatchPickerModal;
