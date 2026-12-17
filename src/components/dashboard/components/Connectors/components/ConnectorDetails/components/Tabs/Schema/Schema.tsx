import {
  Suspense,
  lazy,
  startTransition,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  ActionBar,
  Box,
  Button,
  Checkbox,
  Flex,
  For,
  Grid,
  IconButton,
  Image,
  Input,
  InputGroup,
  Menu,
  Portal,
  Skeleton,
  Text,
} from "@chakra-ui/react";

import { GoPlus } from "react-icons/go";
import { GrRefresh } from "react-icons/gr";
import { IoMdPlay } from "react-icons/io";
import { IoCaretDownSharp } from "react-icons/io5";
import { MdSearch } from "react-icons/md";
import { SlRefresh } from "react-icons/sl";
import { TbDelta, TbTransform } from "react-icons/tb";

import { useOutletContext } from "react-router";

import SandtimeIcon from "@/assets/icons/sand-time-icon.svg";
import Pagination from "@/components/shared/Pagination";
import LoadingSpinner from "@/components/shared/Spinner";
import { toaster } from "@/components/ui/toaster";
import { Tooltip } from "@/components/ui/tooltip";
import { MAX_TABLES_PER_BATCH } from "@/constants/batches";
import { queryClient } from "@/lib/react-query-client";
import { useFetchBatches } from "@/queryOptions/connector/schema/useBatches";
import useFetchConnectorTableById from "@/queryOptions/connector/schema/useFetchTable";
import useFetchTableFields from "@/queryOptions/connector/schema/useFetchTableFields";
import useFetchTableStatus from "@/queryOptions/connector/schema/useFetchTableStatus";
import { usePagination } from "@/queryOptions/connector/schema/usePagination";
import useRefreshDeltaTable from "@/queryOptions/connector/schema/useRefreshDeltaTable";
import useReloadSingleTable from "@/queryOptions/connector/schema/useReloadSingleTable";
import useUpdateSchemaStatus from "@/queryOptions/connector/schema/useUpdateSchemaStatus";
import useUpdateSelectedTables from "@/queryOptions/connector/schema/useUpdateSelectedTables";
import {
  type Connector,
  type ConnectorTable,
  type UnassignedTable,
} from "@/types/connectors";

import { isPrimaryKey } from "../ReverseSchema/utils/validation";
import Actions from "./Actions";
import BatchGroupedPanel from "./Batches/BatchGroupedPanel";
import SAPODataSchema from "./SAPODataSchema";
import { isConnectorTableMarkedSelected } from "./schemaSelection";
import { sortTableFieldEntries } from "./utils/schemaFieldOrder";
import { useIsMutating } from "@tanstack/react-query";

const FileExportTransformModal = lazy(
  () =>
    import(
      "../ReverseSchema/components/FileExportSchema/FileExportTransformModal"
    ),
);

const normalizeConnectorSourceName = (name?: string | null) =>
  (name ?? "").toLowerCase().replace(/[\s\-.]/g, "");

/** Equal tracks so header labels and row icons share the same centers. */
const SCHEMA_ACTION_GRID_WITH_ROUTINE = "repeat(5, minmax(3.5rem, 1fr))";
const SCHEMA_ACTION_GRID = "repeat(4, minmax(3.5rem, 1fr))";
/** Fixed width so header labels line up with row icons when table names are long. */
const SCHEMA_ACTION_AREA_WIDTH_WITH_ROUTINE = "22rem";
const SCHEMA_ACTION_AREA_WIDTH = "17.5rem";

const schemaTableRowTemplateColumns = (withRoutine: boolean) =>
  `24px minmax(0, 1fr) ${
    withRoutine
      ? SCHEMA_ACTION_AREA_WIDTH_WITH_ROUTINE
      : SCHEMA_ACTION_AREA_WIDTH
  }`;

/** Keep header + rows on the same horizontal inset (incl. batch accent border). */
const SCHEMA_ROW_INSET_PROPS = {
  px: 2,
  borderLeftWidth: "3px",
} as const;

interface TableRowProps {
  item: ConnectorTable;
  index: number;
  connectionId: number;
  isExpanded: boolean;
  onToggleExpand: (_table: string) => void;
  /** Aligned with server selection or local overrides (see Schema `effectiveSelectedByTable`). */
  isSelected: boolean;
  onCheckedChange: (_checked: boolean) => void;
  reloadingTables: string[];
  refreshingTables: string[];
  shouldLockAllReloads: boolean;
  shouldLockAllRefreshes: boolean;
  tableStatusData?: {
    tables: Array<{ table: string; status?: string | null }>;
  };
  onReload: () => void;
  onRefresh: () => void;
  batchName?: string | null;
  /** Tables assigned to a batch are treated as selected but cannot be unchecked here. */
  selectionLocked?: boolean;
  showRoutineAction?: boolean;
  hasActiveRoutine?: boolean;
  onOpenRoutine?: () => void;
}
const TableRow = ({
  item,
  index,
  connectionId,
  isExpanded,
  onToggleExpand,
  isSelected,
  onCheckedChange,
  reloadingTables,
  refreshingTables,
  shouldLockAllReloads,
  shouldLockAllRefreshes,
  tableStatusData,
  onReload,
  onRefresh,
  batchName,
  selectionLocked = false,
  showRoutineAction = false,
  hasActiveRoutine = false,
  onOpenRoutine,
}: TableRowProps) => {
  const { table } = item;
  const isEven = index % 2 === 0;
  const inBatch = !!batchName;
  const rowBg = inBatch ? "brand.50" : isEven ? "gray.100" : "white";

  const { data: tableFieldsData } = useFetchTableFields(
    connectionId,
    table,
    isExpanded,
  );

  const orderedFields = useMemo(
    () =>
      sortTableFieldEntries(
        tableFieldsData?.table_fields,
        tableFieldsData?.primary_keys,
      ),
    [tableFieldsData?.table_fields, tableFieldsData?.primary_keys],
  );

  const isThisTableReloading =
    reloadingTables?.some((t) => t.toLowerCase() === table.toLowerCase()) ??
    false;

  const isThisTableRefreshing =
    refreshingTables?.some((t) => t.toLowerCase() === table.toLowerCase()) ??
    false;

  const isThisTableInProgress =
    tableStatusData?.tables?.some(
      (t) => t.table === table && t.status === "in_progress",
    ) ?? false;

  const isReloadButtonDisabled =
    shouldLockAllReloads || isThisTableReloading || isThisTableInProgress;

  const isRefreshButtonDisabled =
    shouldLockAllRefreshes ||
    isThisTableRefreshing ||
    isThisTableInProgress ||
    isThisTableReloading ||
    !item.is_delta;

  return (
    <Flex
      key={table}
      backgroundColor={rowBg}
      direction="column"
      py={2}
      {...SCHEMA_ROW_INSET_PROPS}
      borderRadius={4}
      borderLeftColor={inBatch ? "brand.500" : "transparent"}
    >
      <Grid
        templateColumns={schemaTableRowTemplateColumns(showRoutineAction)}
        alignItems="start"
        width="100%"
        gap={2}
        columnGap={2}
      >
        <Box pt="2px">
          <Box onClick={() => onToggleExpand(table)} cursor="pointer">
            {isExpanded ? <IoCaretDownSharp /> : <IoMdPlay />}
          </Box>
        </Box>

        <Box minW={0} overflow="hidden">
          <Flex alignItems="center" gap={2} minW={0}>
            <Text
              fontSize="sm"
              cursor="pointer"
              onClick={() => onToggleExpand(table)}
              truncate
              minW={0}
              flex={1}
              title={table}
            >
              {table}
            </Text>
            {batchName && (
              <Text
                as="span"
                fontSize="2xs"
                fontWeight="semibold"
                color="brand.700"
                bgColor="brand.100"
                px={1.5}
                py={0.5}
                borderRadius="sm"
                maxW="140px"
                truncate
                title={batchName}
              >
                {batchName}
              </Text>
            )}
          </Flex>

          {isExpanded && (
            <Flex direction="column" gap={2} mt={2}>
              {orderedFields.length > 0 &&
                orderedFields.map(([field, fieldInfo]) => {
                  const dataType =
                    typeof fieldInfo === "string"
                      ? fieldInfo
                      : (fieldInfo as { data_type?: string }).data_type ||
                        "unknown";

                  const isPK = isPrimaryKey(
                    field,
                    fieldInfo,
                    tableFieldsData?.primary_keys,
                  );

                  return (
                    <Flex key={field} gap={2} alignItems="center">
                      {isPK && <Text color="yellow.600">🔑</Text>}
                      <Text fontSize="sm">{field}</Text>
                      <Text color="gray.500">:</Text>
                      <Text fontSize="sm" color="gray.600">
                        {dataType}
                      </Text>
                    </Flex>
                  );
                })}
            </Flex>
          )}
        </Box>

        <Grid
          templateColumns={
            showRoutineAction
              ? SCHEMA_ACTION_GRID_WITH_ROUTINE
              : SCHEMA_ACTION_GRID
          }
          gap={2}
          alignItems="center"
          justifyItems="center"
          w="100%"
          flexShrink={0}
        >
          {showRoutineAction && (
            <Flex justify="center" align="center" w="100%">
              <Tooltip content="Python routine">
                <IconButton
                  size="xs"
                  variant={hasActiveRoutine ? "subtle" : "ghost"}
                  colorPalette="brand"
                  color={hasActiveRoutine ? undefined : "gray.400"}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenRoutine?.();
                  }}
                  aria-label="Python routine"
                >
                  <TbTransform />
                </IconButton>
              </Tooltip>
            </Flex>
          )}
          <Flex justify="center" align="center" w="100%" minH="24px">
            {item.is_delta && (
              <TbDelta color="#2563EB" size={18} title="Delta Table" />
            )}
          </Flex>

          <Flex justify="center" align="center" w="100%">
            <Tooltip
              content={
                isRefreshButtonDisabled
                  ? !item.is_delta
                    ? "Refresh is only available for delta tables"
                    : "Another migration is currently in progress. Please wait until it completes."
                  : "Refresh delta"
              }
            >
              <Box
                color={isRefreshButtonDisabled ? "gray.400" : "inherit"}
                opacity={isRefreshButtonDisabled ? 0.5 : 1}
                p={1}
                onClick={(e) => {
                  if (isRefreshButtonDisabled) {
                    e.preventDefault();
                    e.stopPropagation();
                    return;
                  }
                  onRefresh();
                }}
                cursor={isRefreshButtonDisabled ? "not-allowed" : "pointer"}
                _hover={{
                  color: isRefreshButtonDisabled ? "gray.400" : "brand.500",
                }}
              >
                {isThisTableRefreshing ? (
                  <Image
                    src={SandtimeIcon}
                    boxSize="16px"
                    objectFit="contain"
                  />
                ) : (
                  <SlRefresh />
                )}
              </Box>
            </Tooltip>
          </Flex>

          <Flex justify="center" align="center" w="100%">
            <Tooltip
              content={
                isReloadButtonDisabled
                  ? "Another migration is currently in progress. Please wait until it completes."
                  : "Reload table"
              }
            >
              <Box
                color={isReloadButtonDisabled ? "gray.400" : "inherit"}
                opacity={isReloadButtonDisabled ? 0.5 : 1}
                filter={isReloadButtonDisabled ? "blur(0.3px)" : "none"}
                _hover={{
                  color: isReloadButtonDisabled ? "gray.400" : "brand.500",
                  cursor: isReloadButtonDisabled ? "not-allowed" : "pointer",
                }}
                p={1}
                onClick={(e) => {
                  if (isReloadButtonDisabled) {
                    e.preventDefault();
                    e.stopPropagation();
                    return;
                  }
                  onReload();
                }}
                style={{
                  cursor: isReloadButtonDisabled ? "not-allowed" : "pointer",
                }}
              >
                {isThisTableReloading ? (
                  <Image
                    src={SandtimeIcon}
                    boxSize="16px"
                    objectFit="contain"
                  />
                ) : (
                  <GrRefresh />
                )}
              </Box>
            </Tooltip>
          </Flex>

          <Flex justify="center" align="center" w="100%">
            <Tooltip
              content={
                selectionLocked
                  ? `Assigned to batch "${batchName}" — remove from batch to deselect`
                  : undefined
              }
              disabled={!selectionLocked}
            >
              <Box>
                <Checkbox.Root
                  colorPalette="brand"
                  variant="solid"
                  disabled={selectionLocked}
                  onCheckedChange={({ checked }) =>
                    onCheckedChange(checked === true)
                  }
                  checked={isSelected || selectionLocked}
                >
                  <Checkbox.HiddenInput />
                  <Checkbox.Control
                    cursor={selectionLocked ? "not-allowed" : "pointer"}
                  />
                </Checkbox.Root>
              </Box>
            </Tooltip>
          </Flex>
        </Grid>
      </Grid>
    </Flex>
  );
};

const BatchSchema = () => {
  const context = useOutletContext<Connector>();
  const [shouldShowDisabledState, setShouldShowDisabledState] = useState(false);
  const { disable_update_schema } = context;
  const isNetSuiteSource =
    normalizeConnectorSourceName(context.source_name) === "netsuite";
  const [routineModalOpen, setRoutineModalOpen] = useState(false);
  const [routineTableName, setRoutineTableName] = useState<string | null>(null);

  const { data: allTableData, isLoading: isAllTableListLoading } =
    useFetchConnectorTableById(context.connection_id);

  const { data: routineTableFields } = useFetchTableFields(
    context.connection_id,
    routineTableName ?? "",
    routineModalOpen && !!routineTableName,
  );

  const AllTableList = allTableData?.tables;
  const itemsPerPage = allTableData?.pagination_limit;

  const activeRoutineTableItem = useMemo(() => {
    if (!routineTableName) return null;
    const base = AllTableList?.find((row) => row.table === routineTableName);
    if (!base) return null;
    if (routineTableFields?.table_fields) {
      return {
        ...base,
        table_fields: routineTableFields.table_fields,
      };
    }
    return base;
  }, [AllTableList, routineTableFields, routineTableName]);

  const { data: batchesData } = useFetchBatches(context.connection_id);

  const tableToBatchName = useMemo<Map<string, string>>(() => {
    const map = new Map<string, string>();
    const assignments = batchesData?.table_assignments;
    if (assignments?.length) {
      assignments.forEach((row) => {
        const name = row?.table_name;
        if (typeof name === "string" && name.length > 0) {
          map.set(name.toLowerCase(), row.batch_name);
        }
      });
      return map;
    }
    // Fallback for older API responses that still nest tables on list.
    batchesData?.batches?.forEach((b) => {
      b.tables?.forEach((t) => {
        const name = t?.table_name;
        if (typeof name === "string" && name.length > 0) {
          map.set(name.toLowerCase(), b.name);
        }
      });
    });
    return map;
  }, [batchesData]);

  const { status: schemaStatus } = useUpdateSchemaStatus(
    context.connection_id,
    true,
  );
  const isCheckingSchemaStatus = !!schemaStatus?.is_in_progress;

  const prevIsCheckingRef = useRef(false);
  useEffect(() => {
    if (isCheckingSchemaStatus && !prevIsCheckingRef.current) {
      prevIsCheckingRef.current = true;
    } else if (!isCheckingSchemaStatus) {
      prevIsCheckingRef.current = false;
    }
  }, [isCheckingSchemaStatus]);

  useEffect(() => {
    if (
      schemaStatus &&
      !schemaStatus.is_in_progress &&
      isCheckingSchemaStatus
    ) {
      setTimeout(() => {}, 0);
      queryClient.refetchQueries({
        queryKey: ["ConnectorTable", context.connection_id],
      });
    }
  }, [schemaStatus, isCheckingSchemaStatus, context.connection_id]);

  const { mutate: updateTables, isPending: isAssigningTables } =
    useUpdateSelectedTables({
      connectorId: context.connection_id,
    });

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = useState<string>("");

  const reloadingTables = useMemo(
    () => context.reloadingTables ?? [],
    [context.reloadingTables],
  );
  const setReloadingTables = useMemo(
    () => context.setReloadingTables ?? (() => {}),
    [context.setReloadingTables],
  );
  const [refreshingTables, setRefreshingTables] = useState<string[]>([]);
  const reloadTimestamps = useRef<Record<string, number>>({});
  const refreshTimestamps = useRef<Record<string, number>>({});

  useEffect(() => {
    reloadingTables.forEach((table: string) => {
      if (!reloadTimestamps.current[table]) {
        reloadTimestamps.current[table] = 0;
      }
    });
  }, [reloadingTables]);

  useEffect(() => {
    refreshingTables.forEach((table: string) => {
      if (!refreshTimestamps.current[table]) {
        refreshTimestamps.current[table] = 0;
      }
    });
  }, [refreshingTables]);

  const filteredTables = useMemo(() => {
    const filtered =
      AllTableList?.filter((item: ConnectorTable) =>
        item.table.toLowerCase().includes(searchQuery),
      ) || [];
    return filtered;
  }, [AllTableList, searchQuery]);

  const selectableTables = useMemo(
    () =>
      filteredTables.filter(
        (t) => !tableToBatchName.has(t.table.toLowerCase()),
      ),
    [filteredTables, tableToBatchName],
  );

  const {
    currentData: paginatedTables,
    currentPage,
    totalPages,
    jumpToPage,
  } = usePagination<ConnectorTable>({
    data: filteredTables,
    itemsPerPage,
  });

  const { mutate: reloadSingleTable, isPending: isReloadingSingleTable } =
    useReloadSingleTable({ connectionId: context.connection_id });

  const { mutate: refreshDeltaTable } = useRefreshDeltaTable({
    connectionId: context.connection_id,
  });

  const isRefreshDeltaTableInProgress = useIsMutating({
    mutationKey: ["refreshDeltaTable", context.connection_id],
  });

  const isRefreshSchemaInProgress = useIsMutating({
    mutationKey: ["refreshSchema", context.connection_id],
  });

  const { data: tableStatusData } = useFetchTableStatus(
    context.connection_id,
    true,
  );

  const hasAnyTableInProgress = useMemo(() => {
    const hasTableInProgress =
      tableStatusData?.tables?.some(
        (table) => table.status === "in_progress",
      ) ?? false;
    const isSchemaRefreshing = isRefreshSchemaInProgress > 0;
    const isReloading = isReloadingSingleTable || reloadingTables.length > 0;
    const isRefreshing = refreshingTables.length > 0;
    return (
      hasTableInProgress || isSchemaRefreshing || isReloading || isRefreshing
    );
  }, [
    tableStatusData,
    isRefreshSchemaInProgress,
    isReloadingSingleTable,
    reloadingTables,
    refreshingTables,
  ]);

  const activeMigrations =
    tableStatusData?.tables
      ?.filter((t: { status?: string | null }) => t.status === "in_progress")
      .map((t: { table: string }) => t.table.toLowerCase()) || [];
  const activeReloads = reloadingTables.map((t) => t.toLowerCase());

  const activeRefreshes = activeMigrations.filter(
    (t) => !activeReloads.includes(t),
  );

  const isAnyRefreshing =
    isRefreshDeltaTableInProgress > 0 ||
    activeRefreshes.length > 0 ||
    refreshingTables.length > 0;
  const isSchemaSyncing = isRefreshSchemaInProgress > 0;
  const isReloadingActive =
    isReloadingSingleTable || reloadingTables.length > 0;

  const shouldLockAllReloads = isAnyRefreshing || isSchemaSyncing;
  const shouldLockAllRefreshes = isReloadingActive || isSchemaSyncing;

  useEffect(() => {
    if (hasAnyTableInProgress || isReloadingSingleTable || isAnyRefreshing) {
      setTimeout(() => {
        setShouldShowDisabledState(true);
      }, 0);
    } else if (
      reloadingTables.length === 0 &&
      refreshingTables.length === 0 &&
      !hasAnyTableInProgress
    ) {
      setTimeout(() => {
        setShouldShowDisabledState(false);
      }, 0);
    }
  }, [
    hasAnyTableInProgress,
    isReloadingSingleTable,
    reloadingTables,
    refreshingTables,
    isAnyRefreshing,
  ]);

  const hasSeenInProgressRef = useRef<Record<string, boolean>>({});
  const refreshHasSeenInProgressRef = useRef<Record<string, boolean>>({});

  // Clean up completed reloads
  useEffect(() => {
    if (isReloadingSingleTable) return;
    if (reloadingTables.length === 0 || !tableStatusData?.tables) return;

    const tablesToRemove = reloadingTables.filter((table: string) => {
      const statusItem = tableStatusData.tables.find(
        (t: { table: string; status?: string | null }) =>
          t.table.toLowerCase() === table.toLowerCase(),
      );
      const startTime = reloadTimestamps.current[table];
      const isTimeSafe = !startTime || startTime === 0;

      const status = statusItem?.status;
      if (status === "in_progress") {
        hasSeenInProgressRef.current[table] = true;
        return false;
      }

      const hasSeenInProgress = hasSeenInProgressRef.current[table];
      const isFinished =
        status === "completed" || status === "failed" || status === null;

      if (statusItem && isFinished && (hasSeenInProgress || isTimeSafe)) {
        return true;
      }

      if (!startTime) {
        return true;
      }

      return false;
    });

    if (tablesToRemove.length > 0) {
      setReloadingTables((prev: string[]) =>
        prev.filter((t: string) => !tablesToRemove.includes(t)),
      );

      tablesToRemove.forEach((t) => {
        delete reloadTimestamps.current[t];
        delete hasSeenInProgressRef.current[t];
      });

      queryClient.refetchQueries({
        queryKey: ["ConnectorTable", context.connection_id],
      });
      queryClient.refetchQueries({
        queryKey: ["TableStatus", context.connection_id],
      });
    }
  }, [
    tableStatusData,
    reloadingTables,
    setReloadingTables,
    context.connection_id,
    isReloadingSingleTable,
  ]);

  useEffect(() => {
    if (refreshingTables.length === 0 || !tableStatusData?.tables) return;

    const tablesToRemove = refreshingTables.filter((table: string) => {
      const statusItem = tableStatusData.tables.find(
        (t: { table: string; status?: string | null }) =>
          t.table.toLowerCase() === table.toLowerCase(),
      );
      const startTime = refreshTimestamps.current[table];
      const isTimeSafe = !startTime || startTime === 0;

      const status = statusItem?.status;
      if (status === "in_progress") {
        refreshHasSeenInProgressRef.current[table] = true;
        return false;
      }

      const hasSeenInProgress = refreshHasSeenInProgressRef.current[table];
      const isFinished =
        status === "completed" || status === "failed" || status === null;

      if (statusItem && isFinished && (hasSeenInProgress || isTimeSafe)) {
        return true;
      }

      if (!startTime) {
        return true;
      }

      return false;
    });

    if (tablesToRemove.length > 0) {
      setRefreshingTables((prev: string[]) =>
        prev.filter((t: string) => !tablesToRemove.includes(t)),
      );

      tablesToRemove.forEach((t) => {
        delete refreshTimestamps.current[t];
        delete refreshHasSeenInProgressRef.current[t];
      });

      queryClient.refetchQueries({
        queryKey: ["ConnectorTable", context.connection_id],
      });
      queryClient.refetchQueries({
        queryKey: ["TableStatus", context.connection_id],
      });
    }
  }, [tableStatusData, refreshingTables, context.connection_id]);

  const checkedTables = useMemo<ConnectorTable[]>(() => {
    if (!AllTableList) return [];
    const byKey = new Map<string, ConnectorTable>();
    for (const t of AllTableList) {
      if (isConnectorTableMarkedSelected(t.selected)) {
        byKey.set(t.table.toLowerCase(), t);
      }
    }
    // Batched tables count as selected even if the API selected flag is still false.
    for (const t of AllTableList) {
      const key = t.table.toLowerCase();
      if (tableToBatchName.has(key) && !byKey.has(key)) {
        byKey.set(key, t);
      }
    }
    return Array.from(byKey.values()).sort(
      (a: ConnectorTable, b: ConnectorTable) => {
        const seqA = a.sequence ?? 0;
        const seqB = b.sequence ?? 0;
        return seqA - seqB;
      },
    );
  }, [AllTableList, tableToBatchName]);

  const [copyOfInitialCheckedTables, setCopyOfInitialCheckedTables] = useState<
    ConnectorTable[]
  >([]);
  const [userCheckedTables, setUserCheckedTables] = useState<ConnectorTable[]>(
    () => checkedTables,
  );

  const shouldSkipUpdateRef = useRef(false);
  /**
   * After any checkbox toggle, only `userCheckedTables` drives UI + Migration Batches until Save.
   * Before that, server `checkedTables` drives both so the right panel matches purple checks from API `selected`.
   */
  const [hasLocalSelectionEdits, setHasLocalSelectionEdits] = useState(false);
  /** First checkbox change in this visit: merge from server `checkedTables`; after that use previous `userCheckedTables`. */
  const beganLocalSelectionRef = useRef(false);

  useEffect(() => {
    beganLocalSelectionRef.current = false;
    // Local checkbox edits belong to one connector. Reset when the connector changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset selection edits for the new connector
    setHasLocalSelectionEdits(false);
  }, [context.connection_id]);

  useEffect(() => {
    if (shouldSkipUpdateRef.current) return;
    if (hasLocalSelectionEdits) return;
    // Mirror server selection into the editable copy until the user toggles a checkbox.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- keep the editable selection aligned with the server list
    setCopyOfInitialCheckedTables(checkedTables);
    setUserCheckedTables(checkedTables);
  }, [
    checkedTables,
    disable_update_schema,
    AllTableList,
    hasLocalSelectionEdits,
  ]);

  /** Rows treated as selected for checkboxes + Unassigned column (server truth OR local edits). */
  const effectiveSelectedRows = useMemo<ConnectorTable[]>(() => {
    return hasLocalSelectionEdits ? userCheckedTables : checkedTables;
  }, [hasLocalSelectionEdits, userCheckedTables, checkedTables]);

  const effectiveSelectedKeys = useMemo(() => {
    return new Set(effectiveSelectedRows.map((t) => t.table.toLowerCase()));
  }, [effectiveSelectedRows]);

  const mergeSelectableIntoSelection = (rows: ConnectorTable[]) => {
    if (rows.length === 0) return;
    const applyMerge = () => {
      setHasLocalSelectionEdits(true);
      setUserCheckedTables((prev: ConnectorTable[]) => {
        const base = beganLocalSelectionRef.current ? prev : checkedTables;
        beganLocalSelectionRef.current = true;
        const map = new Map(base.map((t) => [t.table.toLowerCase(), t]));
        for (const row of rows) {
          map.set(row.table.toLowerCase(), row);
        }
        if (map.size > 400) {
          const ordered: ConnectorTable[] = [];
          const seen = new Set<string>();
          for (const catalogRow of AllTableList ?? []) {
            const key = catalogRow.table.toLowerCase();
            const picked = map.get(key);
            if (picked) {
              ordered.push(picked);
              seen.add(key);
            }
          }
          for (const [key, table] of map) {
            if (!seen.has(key)) ordered.push(table);
          }
          return ordered;
        }
        return Array.from(map.values()).sort(
          (a, b) => (a.sequence ?? 0) - (b.sequence ?? 0),
        );
      });
    };
    if (rows.length > 200) {
      startTransition(applyMerge);
      return;
    }
    applyMerge();
  };

  const selectAllOnPage = () => {
    mergeSelectableIntoSelection(
      paginatedTables.filter(
        (t) => !tableToBatchName.has(t.table.toLowerCase()),
      ),
    );
  };

  const selectAllMatchingSearch = () => {
    mergeSelectableIntoSelection(selectableTables);
  };

  const deselectAllMatchingSearch = () => {
    const removable = new Set(
      selectableTables.map((t) => t.table.toLowerCase()),
    );
    if (removable.size === 0) return;
    setHasLocalSelectionEdits(true);
    setUserCheckedTables((prev: ConnectorTable[]) => {
      const base = beganLocalSelectionRef.current ? prev : checkedTables;
      beganLocalSelectionRef.current = true;
      return base.filter((t) => !removable.has(t.table.toLowerCase()));
    });
  };

  const selectableSelectedCount = useMemo(() => {
    return selectableTables.filter((t) =>
      effectiveSelectedKeys.has(t.table.toLowerCase()),
    ).length;
  }, [selectableTables, effectiveSelectedKeys]);

  const hasCheckedTablesChanged = useMemo(() => {
    if (userCheckedTables.length !== copyOfInitialCheckedTables.length) {
      return true;
    }
    const initialKeys = new Set(
      copyOfInitialCheckedTables.map((t) => t.table.toLowerCase()),
    );
    const currentKeys = new Set(
      userCheckedTables.map((t) => t.table.toLowerCase()),
    );
    if (initialKeys.size !== currentKeys.size) return true;
    for (const key of currentKeys) {
      if (!initialKeys.has(key)) return true;
    }
    return false;
  }, [userCheckedTables, copyOfInitialCheckedTables]);

  /**
   * Checked on the left but not assigned to a named batch.
   * mergeUnassigned() dedupes with API unassigned rows; do not exclude API names here
   * (that hid rows when GET /batches lagged, failed, or casing differed).
   */
  const pendingUnassignedTables = useMemo<UnassignedTable[]>(() => {
    return effectiveSelectedRows
      .filter((t) => !tableToBatchName.has(t.table.toLowerCase()))
      .map((t) => ({
        table_name: t.table,
        sequence: t.sequence ?? 0,
        last_synced: t.last_synced ?? null,
      }));
  }, [effectiveSelectedRows, tableToBatchName]);

  const toggleExpand = (table: string) =>
    setExpanded((prev) => ({
      ...prev,
      [table]: !prev[table],
    }));

  const handleAssignTables = () => {
    const selectionRows = hasLocalSelectionEdits
      ? userCheckedTables
      : checkedTables;
    const tablesToAdd = selectionRows.map((t) => t.table);
    const savedTables = [...selectionRows];
    updateTables(
      { selected_tables: tablesToAdd },
      {
        onSuccess: async (response) => {
          const message =
            response?.data?.message || "Tables updated successfully";
          const warning = response?.data?.warning;

          if (warning) {
            toaster.warning({
              title: warning,
            });
          } else {
            toaster.success({
              title: message,
            });
          }

          const unassignedAfterSave = savedTables.filter(
            (t) => !tableToBatchName.has(t.table.toLowerCase()),
          ).length;
          if (unassignedAfterSave > MAX_TABLES_PER_BATCH) {
            toaster.info({
              title: `${unassignedAfterSave} tables saved and unassigned`,
              description:
                "Use Organize into batches on the right to split them (150 per batch).",
            });
          }

          shouldSkipUpdateRef.current = true;
          setCopyOfInitialCheckedTables(savedTables);
          setUserCheckedTables(savedTables);
          setHasLocalSelectionEdits(false);
          beganLocalSelectionRef.current = false;
          shouldSkipUpdateRef.current = false;
        },
      },
    );
  };

  if (isAllTableListLoading) {
    return <LoadingSpinner />;
  }

  return (
    <Flex flexDirection="column" gap={4} pb={8} w="100%">
      <Actions
        shouldShowDisabledState={shouldShowDisabledState}
        setShouldShowDisabledState={setShouldShowDisabledState}
        reloadingTables={reloadingTables}
        onUpdateSchemaComplete={() => {
          queryClient.refetchQueries({
            queryKey: ["ConnectorTable", context.connection_id],
          });
        }}
      />
      <Flex direction="column" gap={1} mr="auto" mt={-4} w="100%" maxW="md">
        <InputGroup endElement={<MdSearch size={28} />}>
          <Input
            placeholder="Search table name"
            size="md"
            onChange={(e) => {
              const query = e.target.value.toLowerCase();
              setSearchQuery(query);
              jumpToPage(1);
            }}
          />
        </InputGroup>
        {hasLocalSelectionEdits && (
          <Text fontSize="xs" color="gray.600">
            Use the Save bar to write your checked tables to the server, then
            add them to a batch.
          </Text>
        )}
        {selectableTables.length > 0 &&
          selectableSelectedCount >= selectableTables.length && (
            <Flex alignItems="center" gap={2} flexWrap="wrap">
              <Text fontSize="xs" color="brand.700">
                {selectableSelectedCount} table
                {selectableSelectedCount === 1 ? "" : "s"} selected
                {searchQuery ? ` matching “${searchQuery.trim()}”` : ""}
              </Text>
              <Button
                size="xs"
                variant="ghost"
                onClick={deselectAllMatchingSearch}
              >
                Clear
              </Button>
            </Flex>
          )}
      </Flex>
      <Grid templateColumns="1fr 1fr" gap={4} alignItems="stretch">
        <Flex
          direction="column"
          borderWidth={1}
          borderColor="gray.300"
          borderRadius="lg"
          padding={4}
          bgColor="white"
          minH={0}
          maxH="72vh"
          overflow="hidden"
        >
          <Grid
            templateColumns={schemaTableRowTemplateColumns(isNetSuiteSource)}
            alignItems="center"
            width="100%"
            gap={2}
            columnGap={2}
            mb={3}
            flexShrink={0}
            py={0}
            {...SCHEMA_ROW_INSET_PROPS}
            borderLeftColor="transparent"
            pr={1}
            css={{ scrollbarGutter: "stable" }}
          >
            <Box aria-hidden />
            <Text fontSize="sm" fontWeight="semibold" minW={0}>
              Table Names
            </Text>
            <Grid
              templateColumns={
                isNetSuiteSource
                  ? SCHEMA_ACTION_GRID_WITH_ROUTINE
                  : SCHEMA_ACTION_GRID
              }
              gap={2}
              alignItems="center"
              justifyItems="center"
              w="100%"
              flexShrink={0}
            >
              {isNetSuiteSource && (
                <Text
                  fontSize="sm"
                  fontWeight="semibold"
                  whiteSpace="nowrap"
                  textAlign="center"
                  w="100%"
                >
                  Routine
                </Text>
              )}
              <Text
                fontSize="sm"
                fontWeight="semibold"
                whiteSpace="nowrap"
                textAlign="center"
                w="100%"
              >
                Delta
              </Text>
              <Text
                fontSize="sm"
                fontWeight="semibold"
                whiteSpace="nowrap"
                textAlign="center"
                w="100%"
              >
                Refresh
              </Text>
              <Text
                fontSize="sm"
                fontWeight="semibold"
                whiteSpace="nowrap"
                textAlign="center"
                w="100%"
              >
                Reload
              </Text>
              <Flex
                alignItems="center"
                justifyContent="center"
                gap={0.5}
                flexWrap="nowrap"
                whiteSpace="nowrap"
                w="100%"
              >
                <Menu.Root>
                  <Menu.Trigger asChild>
                    <Button
                      size="2xs"
                      variant="ghost"
                      colorPalette="brand"
                      px={1}
                      minH="1.25rem"
                      height="1.25rem"
                      fontWeight="semibold"
                      fontSize="sm"
                      lineHeight="1.25"
                      flexShrink={0}
                    >
                      Select All
                    </Button>
                  </Menu.Trigger>
                  <Portal>
                    <Menu.Positioner>
                      <Menu.Content minW="200px">
                        <Menu.Item
                          value="page"
                          onSelect={selectAllOnPage}
                          onClick={selectAllOnPage}
                        >
                          Select all on this page
                        </Menu.Item>
                        <Menu.Item
                          value="matching"
                          onSelect={selectAllMatchingSearch}
                          onClick={selectAllMatchingSearch}
                        >
                          Select all matching search ({selectableTables.length})
                        </Menu.Item>
                        <Menu.Item
                          value="clear"
                          onSelect={deselectAllMatchingSearch}
                          onClick={deselectAllMatchingSearch}
                        >
                          Deselect matching search
                        </Menu.Item>
                      </Menu.Content>
                    </Menu.Positioner>
                  </Portal>
                </Menu.Root>
              </Flex>
            </Grid>
          </Grid>

          {(isAssigningTables || isAllTableListLoading) && (
            <For each={[...Array(10).keys()]}>
              {(_item, index) => <Skeleton key={index} gap="4" height={8} />}
            </For>
          )}

          {!AllTableList?.length && !isAllTableListLoading && (
            <Flex direction="column" alignItems="center">
              <Text>No Tables available</Text>
            </Flex>
          )}

          {!isAssigningTables && (
            <>
              <Flex
                direction="column"
                gap={2}
                flex="1"
                minH={0}
                overflowY="auto"
                pr={1}
                css={{ scrollbarGutter: "stable" }}
              >
                {paginatedTables.map((item, index) => {
                  const { table } = item;
                  const isExpanded = !!expanded[table];
                  const batchName = tableToBatchName.get(table.toLowerCase());

                  return (
                    <TableRow
                      key={table}
                      item={item}
                      index={index}
                      connectionId={context.connection_id}
                      isExpanded={isExpanded}
                      onToggleExpand={toggleExpand}
                      isSelected={effectiveSelectedKeys.has(
                        table.toLowerCase(),
                      )}
                      selectionLocked={!!batchName}
                      onCheckedChange={(checked) => {
                        setHasLocalSelectionEdits(true);
                        setUserCheckedTables((prev: ConnectorTable[]) => {
                          const base = beganLocalSelectionRef.current
                            ? prev
                            : checkedTables;
                          beganLocalSelectionRef.current = true;
                          if (checked) {
                            if (base.some((t) => t.table === table))
                              return base;
                            return [...base, item];
                          }
                          return base.filter(
                            (t: ConnectorTable) => t.table !== table,
                          );
                        });
                      }}
                      reloadingTables={reloadingTables}
                      refreshingTables={refreshingTables}
                      shouldLockAllReloads={shouldLockAllReloads}
                      shouldLockAllRefreshes={shouldLockAllRefreshes}
                      tableStatusData={tableStatusData}
                      batchName={batchName}
                      showRoutineAction={isNetSuiteSource}
                      hasActiveRoutine={
                        !!item.transform_summary?.is_active ||
                        !!item.transform_summary?.has_script
                      }
                      onOpenRoutine={() => {
                        setRoutineTableName(table);
                        setRoutineModalOpen(true);
                      }}
                      onRefresh={() => {
                        setShouldShowDisabledState(true);
                        delete refreshHasSeenInProgressRef.current[table];
                        setRefreshingTables((prev: string[]) => [
                          ...prev,
                          table,
                        ]);
                        refreshTimestamps.current[table] = Date.now();
                        refreshDeltaTable(
                          {
                            connection_id: context.connection_id,
                            table_name: table,
                          },
                          {
                            onError: () => {
                              setRefreshingTables((prev: string[]) =>
                                prev.filter((t: string) => t !== table),
                              );
                              setShouldShowDisabledState(false);
                            },
                          },
                        );
                      }}
                      onReload={() => {
                        setShouldShowDisabledState(true);
                        setReloadingTables((prev: string[]) => [
                          ...prev,
                          table,
                        ]);
                        reloadTimestamps.current[table] = Date.now();
                        reloadSingleTable({
                          connection_id: context.connection_id,
                          table_name: table,
                        });
                      }}
                    />
                  );
                })}
              </Flex>
              {totalPages > 1 && (
                <Flex
                  flexShrink={0}
                  pt={3}
                  borderTopWidth={1}
                  borderColor="gray.200"
                >
                  <Pagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    onPageChange={jumpToPage}
                  />
                </Flex>
              )}
            </>
          )}
        </Flex>

        <BatchGroupedPanel
          connectionId={context.connection_id}
          pendingUnassignedTables={pendingUnassignedTables}
        />
      </Grid>

      <ActionBar.Root open={hasCheckedTablesChanged}>
        <Portal>
          <ActionBar.Positioner>
            <ActionBar.Content>
              <Button
                variant="solid"
                colorPalette="purple"
                size="sm"
                onClick={() => handleAssignTables()}
                loading={isAssigningTables}
              >
                <GoPlus />
                Save
              </Button>
            </ActionBar.Content>
          </ActionBar.Positioner>
        </Portal>
      </ActionBar.Root>

      {isNetSuiteSource && routineModalOpen && activeRoutineTableItem && (
        <Suspense fallback={null}>
          <FileExportTransformModal
            open={routineModalOpen}
            onClose={() => {
              setRoutineModalOpen(false);
              setRoutineTableName(null);
            }}
            connectionId={context.connection_id}
            tableItem={activeRoutineTableItem}
            sourceLabel="NetSuite"
            destinationLabel={context.destination_name || "destination"}
          />
        </Suspense>
      )}
    </Flex>
  );
};

const Schema = () => {
  const context = useOutletContext<Connector>();

  if (
    context.source_name?.toLowerCase().replace(/[\s\-.]/g, "") === "sapodata"
  ) {
    return <SAPODataSchema />;
  }

  return <BatchSchema />;
};

export default Schema;
