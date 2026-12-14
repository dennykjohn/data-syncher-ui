import {
  MAX_TABLES_PER_BATCH,
  chunkTableNames,
  nextBatchName,
} from "@/constants/batches";
import ServerRoutes from "@/constants/server-routes";
import AxiosInstance from "@/lib/axios/api-client";
import { pipelinesQueryKey } from "@/queryOptions/pipeline/usePipeline";
import {
  type AssignTablesPayload,
  type CreateBatchPayload,
  type FetchBatchesResponse,
  type MigrationBatch,
  type UpdateBatchPayload,
} from "@/types/connectors";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export const batchesQueryKey = (connectionId: number) =>
  ["batches", connectionId] as const;

export const batchDetailQueryKey = (connectionId: number, batchId: number) =>
  ["batchDetail", connectionId, batchId] as const;

const fetchBatches = async (
  connectionId: number,
): Promise<FetchBatchesResponse> => {
  const { data } = await AxiosInstance.get<FetchBatchesResponse>(
    ServerRoutes.connector.batches.list(connectionId),
  );
  return {
    batches: data?.batches ?? [],
    unassigned_tables: data?.unassigned_tables ?? [],
  };
};

export function useFetchBatches(connectionId: number, enabled: boolean = true) {
  return useQuery<FetchBatchesResponse>({
    queryKey: batchesQueryKey(connectionId),
    queryFn: () => fetchBatches(connectionId),
    enabled: !!connectionId && enabled,
    staleTime: 60 * 1000,
    refetchOnMount: true,
  });
}

export function useFetchBatchDetail(
  connectionId: number,
  batchId: number,
  enabled: boolean = true,
) {
  return useQuery<MigrationBatch>({
    queryKey: batchDetailQueryKey(connectionId, batchId),
    queryFn: async () => {
      const { data } = await AxiosInstance.get<MigrationBatch>(
        ServerRoutes.connector.batches.detail(connectionId, batchId),
      );
      return data;
    },
    enabled: !!connectionId && !!batchId && enabled,
    staleTime: 30 * 1000,
  });
}

export function useCreateBatch(connectionId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ["createBatch", connectionId],
    mutationFn: async (payload: CreateBatchPayload) => {
      const { data } = await AxiosInstance.post<MigrationBatch>(
        ServerRoutes.connector.batches.list(connectionId),
        payload,
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: batchesQueryKey(connectionId),
      });
      queryClient.invalidateQueries({
        queryKey: ["ConnectorTable", connectionId],
      });
      queryClient.invalidateQueries({
        queryKey: ["ReverseSchema", connectionId],
      });
    },
  });
}

export function useUpdateBatch(connectionId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ["updateBatch", connectionId],
    mutationFn: ({
      batchId,
      payload,
    }: {
      batchId: number;
      payload: UpdateBatchPayload;
    }) =>
      AxiosInstance.patch<MigrationBatch>(
        ServerRoutes.connector.batches.detail(connectionId, batchId),
        payload,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: batchesQueryKey(connectionId),
      });
      queryClient.invalidateQueries({
        queryKey: ["ConnectorTable", connectionId],
      });
      queryClient.invalidateQueries({
        queryKey: ["ReverseSchema", connectionId],
      });
      queryClient.invalidateQueries({
        queryKey: pipelinesQueryKey,
      });
    },
  });
}

export function useDeleteBatch(connectionId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ["deleteBatch", connectionId],
    mutationFn: (batchId: number) =>
      AxiosInstance.delete(
        ServerRoutes.connector.batches.detail(connectionId, batchId),
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: batchesQueryKey(connectionId),
      });
      queryClient.invalidateQueries({
        queryKey: ["ConnectorTable", connectionId],
      });
      queryClient.invalidateQueries({
        queryKey: ["ReverseSchema", connectionId],
      });
    },
  });
}

export function useAddTablesToBatch(connectionId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ["addTablesToBatch", connectionId],
    mutationFn: ({
      batchId,
      payload,
    }: {
      batchId: number;
      payload: AssignTablesPayload;
    }) =>
      AxiosInstance.post(
        ServerRoutes.connector.batches.assignTables(connectionId, batchId),
        payload,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: batchesQueryKey(connectionId),
      });
      queryClient.invalidateQueries({
        queryKey: ["ConnectorTable", connectionId],
      });
      queryClient.invalidateQueries({
        queryKey: ["ReverseSchema", connectionId],
      });
    },
  });
}

export function useRemoveTableFromBatch(connectionId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ["removeTableFromBatch", connectionId],
    mutationFn: ({
      batchId,
      tableName,
    }: {
      batchId: number;
      tableName: string;
    }) =>
      AxiosInstance.delete(
        ServerRoutes.connector.batches.removeTable(
          connectionId,
          batchId,
          tableName,
        ),
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: batchesQueryKey(connectionId),
      });
      queryClient.invalidateQueries({
        queryKey: ["ConnectorTable", connectionId],
      });
      queryClient.invalidateQueries({
        queryKey: ["ReverseSchema", connectionId],
      });
    },
  });
}

export function useRunBatchNow(connectionId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ["runBatchNow", connectionId],
    mutationFn: (batchId: number) =>
      AxiosInstance.post(
        ServerRoutes.connector.batches.runNow(connectionId, batchId),
      ),
    onSuccess: (_data, batchId) => {
      queryClient.invalidateQueries({
        queryKey: batchesQueryKey(connectionId),
      });
      queryClient.invalidateQueries({
        queryKey: batchDetailQueryKey(connectionId, batchId),
      });
    },
  });
}

const defaultCreateBatchPayload = (): CreateBatchPayload => ({
  time_frequency: "15",
  execution_order: "parallel",
  schedule_type: "interval",
  schedule_config: {},
  sync_start_date: null,
});

export async function addTablesToBatchChunked(
  connectionId: number,
  batchId: number,
  tables: string[],
  maxPerChunk: number = MAX_TABLES_PER_BATCH,
): Promise<void> {
  const chunks = chunkTableNames(tables, maxPerChunk);
  for (const chunk of chunks) {
    if (chunk.length === 0) continue;
    await AxiosInstance.post(
      ServerRoutes.connector.batches.assignTables(connectionId, batchId),
      { tables: chunk } satisfies AssignTablesPayload,
    );
  }
}

export type DistributeTablesResult = {
  created: { id: number; name: string; count: number }[];
};

export type DistributeTablesProgress = (
  _message: string,
  _index: number,
  _total: number,
) => void;

export async function distributeTablesIntoBatches({
  connectionId,
  tableNames,
  maxPerBatch = MAX_TABLES_PER_BATCH,
  namePrefix = "Batch",
  existingBatchCount = 0,
  existingBatches = [],
  onProgress,
}: {
  connectionId: number;
  tableNames: string[];
  maxPerBatch?: number;
  namePrefix?: string;
  existingBatchCount?: number;
  existingBatches?: MigrationBatch[];
  onProgress?: DistributeTablesProgress;
}): Promise<DistributeTablesResult> {
  const chunks = chunkTableNames(tableNames, maxPerBatch);
  const created: DistributeTablesResult["created"] = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    if (chunk.length === 0) continue;

    onProgress?.(
      `Creating batch ${i + 1} of ${chunks.length}…`,
      i + 1,
      chunks.length,
    );

    const useNumbered =
      namePrefix.trim().toLowerCase() === "batch" || namePrefix.trim() === "";
    const batchName = useNumbered
      ? nextBatchName(existingBatches, 0)
      : `${namePrefix.trim()} ${existingBatchCount + i + 1}`;

    const { data: batch } = await AxiosInstance.post<MigrationBatch>(
      ServerRoutes.connector.batches.list(connectionId),
      {
        ...defaultCreateBatchPayload(),
        name: batchName,
      },
    );

    if (!batch?.id) {
      throw new Error("Batch create returned empty response");
    }

    await AxiosInstance.post(
      ServerRoutes.connector.batches.assignTables(connectionId, batch.id),
      { tables: chunk } satisfies AssignTablesPayload,
    );

    created.push({
      id: batch.id,
      name: batch.name ?? batchName,
      count: chunk.length,
    });
    existingBatches = [...existingBatches, batch];
  }

  return { created };
}

export function useToggleBatch(connectionId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ["toggleBatch", connectionId],
    mutationFn: (batchId: number) =>
      AxiosInstance.post(
        ServerRoutes.connector.batches.toggle(connectionId, batchId),
      ),
    onSuccess: (_data, batchId) => {
      queryClient.invalidateQueries({
        queryKey: batchesQueryKey(connectionId),
      });
      queryClient.invalidateQueries({
        queryKey: batchDetailQueryKey(connectionId, batchId),
      });
    },
  });
}
