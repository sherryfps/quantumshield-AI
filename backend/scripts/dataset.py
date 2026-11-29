from app.core.config import REPORT, write_json
from app.ml.dataset import DatasetError, load_dataset


def main() -> None:
    try:
        data = load_dataset()
    except DatasetError as error:
        raise SystemExit(str(error)) from error
    write_json(REPORT, data.report)
    for name, partition in [("Training", data.training), ("Testing", data.testing)]:
        print(f"{name}: {len(partition.rows):,} rows | labels {partition.quality['labels']}")
        print(f"  categories: {partition.quality['attacks']}")
        print(f"  repeated predictors: {partition.quality['feature_duplicates']:,}")
    print(f"Official test rows sharing training predictors: {data.overlap.sum():,}")
    print(f"Quality report: {REPORT}")


if __name__ == "__main__":
    main()
