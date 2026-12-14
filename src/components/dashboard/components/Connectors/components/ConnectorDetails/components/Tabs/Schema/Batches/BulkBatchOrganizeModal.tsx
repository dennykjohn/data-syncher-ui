import { useMemo, useState } from "react";

import {
  Box,
  Button,
  CloseButton,
  Collapsible,
  Dialog,
  Field,
  Flex,
  Input,
  Portal,
  Text,
} from "@chakra-ui/react";

import { toaster } from "@/components/ui/toaster";
import { MAX_TABLES_PER_BATCH, chunkTableNames } from "@/constants/batches";
import {
  batchesQueryKey,
  distributeTablesIntoBatches,
} from "@/queryOptions/connector/schema/useBatches";
import { type MigrationBatch } from "@/types/connectors";

import { useQueryClient } from "@tanstack/react-query";

interface BulkBatchOrganizeModalProps {
  open: boolean;
  onClose: () => void;
  connectionId: number;
  tableNames: string[];
  batches: MigrationBatch[];
  hasPendingUnsaved?: boolean;
}

const BulkBatchOrganizeModal = ({
  open,
  onClose,
  connectionId,
  tableNames,
  batches,
  hasPendingUnsaved = false,
}: BulkBatchOrganizeModalProps) => {
  const queryClient = useQueryClient();
  const [namePrefix, setNamePrefix] = useState("Batch");
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const chunks = useMemo(
    () => chunkTableNames(tableNames, MAX_TABLES_PER_BATCH),
    [tableNames],
  );

  const summaryParts = useMemo(() => chunks.map((c) => c.length), [chunks]);
  const summaryText = summaryParts.join(" + ");

  const handleConfirm = async () => {
    if (hasPendingUnsaved) {
      toaster.warning({
        title: "Save selection first",
        description:
          "Use Save on the schema page before organizing tables into batches.",
      });
      return;
    }
    if (tableNames.length === 0) return;

    setRunning(true);
    setProgress("Starting…");
    try {
      const { created } = await distributeTablesIntoBatches({
        connectionId,
        tableNames,
        namePrefix,
        existingBatchCount: batches.length,
        existingBatches: batches,
        onProgress: (message) => setProgress(message),
      });

      await queryClient.invalidateQueries({
        queryKey: batchesQueryKey(connectionId),
      });
      await queryClient.invalidateQueries({
        queryKey: ["ConnectorTable", connectionId],
      });

      const totalAssigned = created.reduce((sum, c) => sum + c.count, 0);
      toaster.success({
        title: `Created ${created.length} batch${created.length === 1 ? "" : "es"} · ${totalAssigned} tables`,
        description: "Open Scheduling to build task chains and set cron.",
      });
      onClose();
    } catch {
      toaster.error({
        title: "Could not organize batches",
        description: progress ?? undefined,
      });
    } finally {
      setRunning(false);
      setProgress(null);
    }
  };

  return (
    <Dialog.Root lazyMount open={open} size="md">
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title>Organize into batches</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Flex direction="column" gap={3}>
                {hasPendingUnsaved && (
                  <Text fontSize="sm" color="orange.700">
                    Save your table selection on the left before organizing into
                    batches.
                  </Text>
                )}
                <Text fontSize="sm" color="gray.700">
                  {tableNames.length} unassigned table
                  {tableNames.length === 1 ? "" : "s"} → {chunks.length} batch
                  {chunks.length === 1 ? "" : "es"} ({summaryText}, max{" "}
                  {MAX_TABLES_PER_BATCH} per batch).
                </Text>

                <Field.Root>
                  <Field.Label>Batch name prefix</Field.Label>
                  <Input
                    size="sm"
                    value={namePrefix}
                    onChange={(e) => setNamePrefix(e.target.value)}
                    placeholder="Batch"
                  />
                  <Field.HelperText>
                    Numbered names continue from your existing batches (e.g.
                    Batch {batches.length + 1}).
                  </Field.HelperText>
                </Field.Root>

                <Collapsible.Root
                  open={previewOpen}
                  onOpenChange={(e) => setPreviewOpen(e.open)}
                >
                  <Collapsible.Trigger asChild>
                    <Button size="xs" variant="ghost" alignSelf="flex-start">
                      {previewOpen ? "Hide" : "Show"} preview
                    </Button>
                  </Collapsible.Trigger>
                  <Collapsible.Content>
                    <Box
                      mt={2}
                      maxH="200px"
                      overflowY="auto"
                      borderWidth={1}
                      borderColor="gray.200"
                      borderRadius="md"
                      p={2}
                    >
                      {chunks.map((chunk, idx) => (
                        <Text key={idx} fontSize="xs" color="gray.600" mb={1}>
                          Batch slice {idx + 1}: {chunk.length} tables
                          {chunk.length <= 5
                            ? ` (${chunk.join(", ")})`
                            : ` (${chunk.slice(0, 3).join(", ")}…)`}
                        </Text>
                      ))}
                    </Box>
                  </Collapsible.Content>
                </Collapsible.Root>

                {progress && (
                  <Text fontSize="xs" color="gray.500">
                    {progress}
                  </Text>
                )}
              </Flex>
            </Dialog.Body>
            <Dialog.Footer>
              <Dialog.ActionTrigger asChild>
                <Button variant="outline" onClick={onClose} disabled={running}>
                  Cancel
                </Button>
              </Dialog.ActionTrigger>
              <Button
                colorPalette="brand"
                loading={running}
                disabled={tableNames.length === 0 || hasPendingUnsaved}
                onClick={handleConfirm}
              >
                Create {chunks.length} batch{chunks.length === 1 ? "" : "es"}
              </Button>
            </Dialog.Footer>
            <Dialog.CloseTrigger asChild>
              <CloseButton size="sm" onClick={onClose} />
            </Dialog.CloseTrigger>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
};

export default BulkBatchOrganizeModal;
