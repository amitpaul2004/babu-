
#include <stdio.h>

int main() {
    int n, m;

    printf("Enter the number of processes: ");
    scanf("%d", &n);

    printf("Enter the number of resource types: ");
    scanf("%d", &m);

    int alloc[n][m], request[n][m];
    int available[m], work[m];
    int finish[n], safeSeq[n];

    printf("Enter Allocation Matrix:\n");
    for (int i = 0; i < n; i++) {
        for (int j = 0; j < m; j++) {
            scanf("%d", &alloc[i][j]);
        }
    }

    printf("Enter Request Matrix:\n");
    for (int i = 0; i < n; i++) {
        for (int j = 0; j < m; j++) {
            scanf("%d", &request[i][j]);
        }
    }

    printf("Enter Available Resources:\n");
    for (int j = 0; j < m; j++) {
        scanf("%d", &available[j]);
        work[j] = available[j];
    }

    for (int i = 0; i < n; i++) {
        finish[i] = 0;
    }

    int count = 0;

    while (count < n) {
        int found = 0;

        for (int i = 0; i < n; i++) {
            if (finish[i] == 0) {
                int canFinish = 1;

                for (int j = 0; j < m; j++) {
                    if (request[i][j] > work[j]) {
                        canFinish = 0;
                        break;
                    }
                }

                if (canFinish) {
                    for (int j = 0; j < m; j++) {
                        work[j] += alloc[i][j];
                    }

                    finish[i] = 1;
                    safeSeq[count++] = i;
                    found = 1;
                }
            }
        }

        if (!found)
            break;
    }

    if (count == n) {
        printf("\nNo Deadlock Occurred\n");
        printf("Safe Sequence: ");

        for (int i = 0; i < n; i++) {
            printf("P%d", safeSeq[i]);

            if (i < n - 1)
                printf(" -> ");
        }
    } else {
        printf("\nDeadlock Occurred\n");
        printf("Deadlocked Processes: ");

        for (int i = 0; i < n; i++) {
            if (finish[i] == 0)
                printf("P%d ", i);
        }
    }

    return 0;
}
