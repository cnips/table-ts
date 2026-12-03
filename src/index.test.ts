import { describe, it, expect } from "vitest";
import { BulkInsertError, CnipsTableAccessor } from "./index";

const accessorReturning = (status: number, body: string) =>
  new CnipsTableAccessor<any>("https://example.com", "api-key", {
    fetchFn: async () => new Response(body, { status }),
  });

describe("insert/bulkInsert row errors", () => {
  it("throws BulkInsertError on partial success", async () => {
    const a = accessorReturning(
      201,
      `{"success":true,"data":{"total":3,"inserted":2,"failedRows":1,"failed":[{"row":1,"field":"email","code":"DUPLICATE_KEY","message":"duplicate email"}]}}`
    );
    const err = await a.bulkInsert("t1", [{}, {}, {}]).catch((e) => e);
    expect(err).toBeInstanceOf(BulkInsertError);
    expect(err).toMatchObject({ total: 3, inserted: 2, failedRows: 1 });
    expect(err.failed[0]).toMatchObject({ row: 1, code: "DUPLICATE_KEY" });
    expect(err.message).toContain("2 of 3 row(s) inserted");
  });

  it("throws BulkInsertError on all-failed validation (400)", async () => {
    const a = accessorReturning(
      400,
      `{"success":true,"data":{"total":2,"inserted":0,"failedRows":2,"failed":[{"row":0,"code":"SCHEMA_INVALID","message":"bad"},{"row":1,"code":"SCHEMA_INVALID","message":"bad"}]}}`
    );
    const err = await a.bulkInsert("t1", [{}, {}]).catch((e) => e);
    expect(err).toBeInstanceOf(BulkInsertError);
    expect(err).toMatchObject({ inserted: 0, failedRows: 2 });
  });

  it("throws BulkInsertError from insert on duplicate (409)", async () => {
    const a = accessorReturning(
      409,
      `{"success":true,"data":{"total":1,"inserted":0,"failedRows":1,"failed":[{"row":0,"field":"id","code":"DUPLICATE_KEY","message":"duplicate id"}]}}`
    );
    const err = await a.insert("t1", { id: 1 }).catch((e) => e);
    expect(err).toBeInstanceOf(BulkInsertError);
    expect(err.failed[0].code).toBe("DUPLICATE_KEY");
  });

  it("resolves on full success with new body", async () => {
    const a = accessorReturning(
      201,
      `{"success":true,"data":{"total":2,"inserted":2,"failedRows":0,"list":[{"_id":"1"},{"_id":"2"}],"failed":[]}}`
    );
    await expect(a.bulkInsert("t1", [{}, {}])).resolves.toBeUndefined();
  });

  it("resolves on legacy bare-array body", async () => {
    const a = accessorReturning(201, `{"success":true,"data":[{"_id":"1"}]}`);
    await expect(a.insert("t1", {})).resolves.toBeUndefined();
  });

  it("falls back to status error for non-row error envelope", async () => {
    const a = accessorReturning(
      401,
      `{"success":false,"error":{"code":"UNAUTHORIZED","message":"bad key"}}`
    );
    const err = await a.insert("t1", {}).catch((e) => e);
    expect(err).not.toBeInstanceOf(BulkInsertError);
    expect(err.message).toContain("unexpected status code 401");
  });
});
