import {
  SAVE_SELECTION_CHUNK_SIZE,
  chunkTableNames,
} from "@/constants/batches";
import ServerRoutes from "@/constants/server-routes";
import AxiosInstance from "@/lib/axios/api-client";
import {
  type ExcelConditionalFormat,
  type ExcelOptions,
} from "@/types/connectors";

import { batchesQueryKey } from "./useBatches";
import { useMutation, useQueryClient } from "@tanstack/react-query";

type UpdateSelectedTablesPayload = {
  selected_tables: string[];
  truncate_flags?: Record<string, boolean>;
  output_file_names?: Record<string, string>;
  table_export_settings?: Record<
    string,
    {
      output_file_name?: string;
      target_folder?: string;
      file_format?: "csv" | "json" | "parquet" | "excel";
      csv_delimiter?: string;
      csv_quote_char?: string;
      add_utc_timestamp?: boolean;
      notification_email_group_ids?: number[];
      email_custom_fields?: {
        subject?: string;
        subject_styles?: {
          bold?: boolean;
          italic?: boolean;
          color?: string;
          font_family?: string;
          font_size?: string;
        } | null;
        body_fields?: string[];
        greeting_name?: string;
        greeting_styles?: {
          bold?: boolean;
          italic?: boolean;
          color?: string;
          font_family?: string;
          font_size?: string;
        } | null;
        body_content?: string;
        body_styles?: {
          bold?: boolean;
          italic?: boolean;
          color?: string;
          font_family?: string;
          font_size?: string;
        } | null;
        team_name?: string;
        team_styles?: {
          bold?: boolean;
          italic?: boolean;
          color?: string;
          font_family?: string;
          font_size?: string;
        } | null;
        styles?: {
          bold?: boolean;
          italic?: boolean;
          color?: string;
          font_family?: string;
          font_size?: string;
        } | null;
      };
      excel_sheet_name?: string;
      excel_options?: ExcelOptions;
      excel_conditional_formats?: ExcelConditionalFormat[];
    }
  >;
};

export const updateSelectedTables = (
  connectorId: number,
  payload: UpdateSelectedTablesPayload,
) =>
  AxiosInstance.post(
    ServerRoutes.connector.updateSelectedTables(connectorId),
    payload,
  );

/** Full replacement API — send cumulative slices so the final POST matches the full selection. */
export async function updateSelectedTablesChunked(
  connectorId: number,
  payload: UpdateSelectedTablesPayload,
): Promise<Awaited<ReturnType<typeof updateSelectedTables>>> {
  const tables = payload.selected_tables ?? [];
  if (tables.length <= SAVE_SELECTION_CHUNK_SIZE) {
    return updateSelectedTables(connectorId, payload);
  }

  const chunks = chunkTableNames(tables, SAVE_SELECTION_CHUNK_SIZE);
  let cumulative: string[] = [];
  let lastResponse: Awaited<ReturnType<typeof updateSelectedTables>> | null =
    null;

  for (let i = 0; i < chunks.length; i++) {
    cumulative = [...cumulative, ...chunks[i]];
    const isLast = i === chunks.length - 1;
    lastResponse = await updateSelectedTables(connectorId, {
      ...payload,
      selected_tables: cumulative,
      ...(isLast
        ? {}
        : {
            truncate_flags: undefined,
            table_export_settings: undefined,
            output_file_names: undefined,
          }),
    });
  }

  if (!lastResponse) {
    return updateSelectedTables(connectorId, payload);
  }
  return lastResponse;
}

const useUpdateSelectedTables = ({ connectorId }: { connectorId: number }) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateSelectedTablesPayload) =>
      updateSelectedTablesChunked(connectorId, payload),

    onSuccess: async () => {
      // Wait for refetch to complete before resolving
      await queryClient.refetchQueries({
        queryKey: ["ConnectorTable", connectorId],
      });
      await queryClient.refetchQueries({
        queryKey: ["SelectedTables", connectorId],
      });
      await queryClient.refetchQueries({
        queryKey: ["ReverseSchema", connectorId],
      });
      await queryClient.refetchQueries({
        queryKey: batchesQueryKey(connectorId),
      });

      queryClient.invalidateQueries({
        queryKey: ["TableStatus", connectorId],
      });
    },
  });
};

export default useUpdateSelectedTables;
