
#include <stdio.h>

int main()
{
    int n, m;
    int i, j;
    int count, found, canFinish;

    int alloc[100][100];
    int request[100][100];
    int available[100];
    int work[100];
    int finish[100];
    int safeSeq[100];

    printf("Enter the number of processes: ");
    scanf("%d", &n);

    printf("Enter the number of resource types: ");
    scanf("%d", &m);

    if (n <= 0 || n > 100 || m <= 0 || m > 100)
    {
        printf("Invalid number of processes or resources.");
        return 0;
    }

    printf("Enter Allocation Matrix:\n");

    for (i = 0; i < n; i++)
    {
        for (j = 0; j < m; j++)
        {
            scanf("%d", &alloc[i][j]);
        }
    }

    printf("Enter Request Matrix:\n");

    for (i = 0; i < n; i++)
    {
        for (j = 0; j < m; j++)
        {
            scanf("%d", &request[i][j]);
        }
    }

    printf("Enter Available Resources:\n");

    for (j = 0; j < m; j++)
    {
        scanf("%d", &available[j]);
        work[j] = available[j];
    }

    for (i = 0; i < n; i++)
    {
        finish[i] = 0;
    }

    count = 0;

    while (count < n)
    {
        found = 0;

        for (i = 0; i < n; i++)
        {
            if (finish[i] == 0)
            {
                canFinish = 1;

                for (j = 0; j < m; j++)
                {
                    if (request[i][j] > work[j])
                    {
                        canFinish = 0;
                        break;
                    }
                }

                if (canFinish == 1)
                {
                    for (j = 0; j < m; j++)
                    {
                        work[j] = work[j] + alloc[i][j];
                    }

                    finish[i] = 1;
                    safeSeq[count] = i;
                    count++;
                    found = 1;
                }
            }
        }

        if (found == 0)
        {
            break;
        }
    }

    if (count == n)
    {
        printf("\nNo Deadlock Occurred\n");

        printf("Safe Sequence: ");

        for (i = 0; i < n; i++)
        {
            printf("P%d", safeSeq[i]);

            if (i < n - 1)
            {
                printf(" -> ");
            }
        }
    }
    else
    {
        printf("\nDeadlock Occurred\n");

        printf("Deadlocked Processes: ");

        for (i = 0; i < n; i++)
        {
            if (finish[i] == 0)
            {
                printf("P%d ", i);
            }
        }
    }

    printf("\n");

    return 0;
}
